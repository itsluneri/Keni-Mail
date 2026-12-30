import addressparser from 'nodemailer/lib/addressparser'
import type { Address, Draft, Role } from '../shared/types.ts'
import type { AccountHooks, Arrival } from './account.ts'
import type { AccountRow, Dirty, Store } from './db.ts'
import { classify } from './parse.ts'
import { readHead } from './spam.ts'
import { htmlToText } from './text.ts'

const API = 'https://api.resend.com'
const EVERY = 30_000
const SWEEP = 20
const GAP = 130
const MAX_FILE = 40_000_000

const FOLDERS = [
  { path: 'inbox', name: 'Inbox', role: 'inbox' },
  { path: 'sent', name: 'Sent', role: 'sent' },
  { path: 'archive', name: 'Archive', role: 'archive' },
  { path: 'spam', name: 'Spam', role: 'junk' },
  { path: 'trash', name: 'Trash', role: 'trash' },
] as const

type Place = (typeof FOLDERS)[number]['path']
type Page<T> = { data: T[]; has_more: boolean }

type RemoteBox = { id: string; email_address: string; from_name: string | null }

type RemoteThread = {
  id: string
  email_count: number
  read: boolean
  received_at: string
  folder: Place
}

type RemoteMail = {
  id: string
  direction: 'inbound' | 'outbound'
  from: string
  to: string[]
  cc: string[]
  reply_to: string[]
  subject: string | null
  message_id: string | null
  html: string | null
  text: string | null
  attachments: { id: string; filename: string | null; size: number | null }[]
  read: boolean
  received_at: string
}

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
}

export const typeOf = (name: string) =>
  TYPES[name.split('.').at(-1)?.toLowerCase() ?? ''] ?? 'application/octet-stream'

class Trouble extends Error {
  readonly status: number
  constructor(status: number, text: string, cause?: unknown) {
    super(text, { cause })
    this.status = status
  }
}

const people = (list: string[]): Address[] =>
  list.flatMap((one) =>
    addressparser(one, { flatten: true }).flatMap(({ name, address }) =>
      address ? [{ name: name ?? '', address: address.toLowerCase() }] : [],
    ),
  )

const written = ({ name, address }: Address) =>
  name ? `"${name.replace(/["\\\r\n]/g, '')}" <${address}>` : address

export class Resend {
  readonly #key: string
  readonly #base: string
  #last: Promise<unknown> = Promise.resolve()

  constructor(key: string, base = API) {
    this.#key = key
    this.#base = base
  }

  ask<T>(method: string, path: string, body?: object, extra: Record<string, string> = {}) {
    const turn = this.#last.then(() => this.#send<T>(method, path, body, extra))
    this.#last = turn.catch(() => {}).then(() => new Promise((done) => setTimeout(done, GAP)))
    return turn
  }

  async #send<T>(
    method: string,
    path: string,
    body: object | undefined,
    extra: Record<string, string>,
    left = 3,
  ): Promise<T> {
    let answer: Response
    try {
      answer = await fetch(`${this.#base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.#key}`,
          accept: 'application/json',
          'user-agent': 'KeniMail/1.0',
          ...(body ? { 'content-type': 'application/json' } : {}),
          ...extra,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(60_000),
      })
    } catch (cause) {
      throw new Trouble(0, 'Resend can’t be reached. Check your internet.', cause)
    }
    if (answer.status === 429 && left > 0) {
      const wait = Math.min(10, Number(answer.headers.get('ratelimit-reset')) || 1)
      await new Promise((done) => setTimeout(done, wait * 1000))
      return this.#send(method, path, body, extra, left - 1)
    }
    const data = (await answer.json().catch(() => ({}))) as { message?: string; name?: string }
    if (answer.ok) return data as T
    if (answer.status === 401 || data.name === 'invalid_api_key')
      throw new Trouble(401, 'Resend didn’t accept this API key.')
    if (answer.status === 403 || data.name === 'restricted_api_key')
      throw new Trouble(403, 'This API key may only send. Create one with full access.')
    throw new Trouble(answer.status, data.message?.slice(0, 200) || 'Resend had a problem.')
  }

  async inbox(email: string) {
    let after = ''
    for (let page = 0; page < 20; page++) {
      const { data, has_more } = await this.ask<Page<RemoteBox>>(
        'GET',
        `/inboxes?limit=100${after}`,
      )
      const found = data.find((one) => one.email_address.toLowerCase() === email.toLowerCase())
      if (found) return { id: found.id, name: found.from_name?.trim() ?? '' }
      const last = data.at(-1)
      if (!has_more || !last) break
      after = `&after=${last.id}`
    }
    throw new Trouble(
      404,
      `There’s no inbox for ${email} in this Resend team. Create it under Inboxes first.`,
    )
  }

  async file(mail: string, id: string, received: boolean) {
    const at = received ? `/emails/receiving/${mail}` : `/emails/${mail}`
    const { download_url: url } = await this.ask<{ download_url: string }>(
      'GET',
      `${at}/attachments/${encodeURIComponent(id)}`,
    )
    if (!url.startsWith('https://') && !this.#base.startsWith('http://127.0.0.1'))
      throw new Error('Resend gave no safe link for this file.')
    const answer = await fetch(url, { signal: AbortSignal.timeout(120_000) })
    if (!answer.ok) throw new Error('This file couldn’t be downloaded.')
    const data = Buffer.from(await answer.arrayBuffer())
    if (data.length > MAX_FILE) throw new Error('This file is too big.')
    return data
  }
}

export class ResendSync {
  readonly id: number
  #store: Store
  #hooks: AccountHooks
  #base: string | undefined
  #api: Resend | null = null
  #box = ''
  #timer: NodeJS.Timeout | undefined
  #pushTimer: NodeJS.Timeout | undefined
  #round: Promise<void> | null = null
  #stopped = false
  #turns = 0
  #ready = false

  constructor(id: number, store: Store, hooks: AccountHooks, base?: string) {
    this.id = id
    this.#store = store
    this.#hooks = hooks
    this.#base = base
  }

  #row(): AccountRow {
    const row = this.#store.account(this.id)
    if (!row) throw new Error('This account is gone.')
    return row
  }

  async #open() {
    if (this.#api && this.#box) return this.#api
    const { pass = '' } = await this.#hooks.auth(this.id, false)
    const api = new Resend(pass, this.#base)
    const { id, name } = await api.inbox(this.#row().email)
    this.#box = id
    if (name !== this.#row().name) this.#store.updateAccount(this.id, { name })
    this.#api = api
    return api
  }

  #at(path: string) {
    return `/inboxes/${this.#box}${path}`
  }

  start() {
    void this.sync()
  }

  async stop() {
    this.#stopped = true
    clearTimeout(this.#timer)
    clearTimeout(this.#pushTimer)
    await Promise.race([this.#round, new Promise((done) => setTimeout(done, 500))])
  }

  restart() {
    this.#api = null
    this.#box = ''
    this.#turns = 0
    void this.sync()
  }

  sync(): Promise<void> {
    if (this.#stopped) return Promise.resolve()
    this.#round ??= this.#cycle().finally(() => {
      this.#round = null
      clearTimeout(this.#timer)
      if (!this.#stopped) this.#timer = setTimeout(() => void this.sync(), EVERY)
    })
    return this.#round
  }

  async #cycle() {
    if (!this.#ready) this.#hooks.state(this.id, 'connecting', '')
    try {
      await this.#open()
      if (!this.#ready) {
        this.#store.setFolders(this.id, [...FOLDERS])
        this.#hooks.state(this.id, 'syncing', '')
      }
      await this.#push()
      const first = this.#store.role(this.id, 'inbox')?.low_uid === null
      await this.#pull(first || this.#turns++ % SWEEP === 0, first)
      if (this.#stopped) return
      for (const { role } of FOLDERS) {
        const folder = this.#store.role(this.id, role)
        if (folder) this.#store.saveFolder(folder.id, { low_uid: 1, complete: 1 })
      }
      this.#ready = true
      this.#hooks.state(this.id, 'ready', '')
    } catch (error) {
      if (this.#stopped) return
      const { status = 0, message } = error as Trouble
      this.#hooks.state(
        this.id,
        [401, 403, 404].includes(status) ? 'auth' : 'offline',
        message || 'Something went wrong.',
      )
      this.#ready = false
      this.#api = null
    }
  }

  async #pull(everything: boolean, first: boolean) {
    const api = await this.#open()
    const arrivals: Arrival[] = []
    const seen = new Set<string>()
    let after = ''
    for (;;) {
      const page = await api.ask<Page<RemoteThread>>(
        'GET',
        this.#at(`/threads?folders=inbox,sent,archive,spam,trash&limit=100${after}`),
      )
      let changed = 0
      for (const thread of page.data) {
        if (this.#stopped) return
        seen.add(thread.id)
        const known = this.#store.remote(this.id, thread.id)
        const sig = [thread.email_count, thread.read, thread.received_at, thread.folder].join(' ')
        if (known.sig === sig) continue
        changed++
        arrivals.push(...(await this.#thread(thread)))
        this.#store.remoteSigned(known.id, sig)
        this.#hooks.changed(this.id)
      }
      const last = page.data.at(-1)
      if (!page.has_more || !last || (!everything && changed < page.data.length)) break
      after = `&after=${last.id}`
    }
    if (everything)
      for (const thread of this.#store.remoteThreads(this.id))
        if (!seen.has(thread.key)) this.#forget(thread)
    if (first) this.#store.promoteKnown(this.id)
    const fresh = first ? [] : arrivals.filter((one) => !one.seen)
    if (fresh.length) this.#hooks.arrived(this.id, this.#hooks.caught(this.id, fresh))
  }

  #forget(thread: { id: number; key: string }) {
    const mails = this.#store.remoteIn(this.id, thread.key)
    const rows = mails.flatMap((one) => this.#store.byUid(this.id, one.id)?.id ?? [])
    this.#store.pushedDelete(rows)
    for (const one of [...mails, thread]) this.#store.dropRemote(one.id)
    this.#hooks.changed(this.id)
  }

  async #thread(thread: RemoteThread) {
    const api = await this.#open()
    const mails: RemoteMail[] = []
    let after = ''
    for (;;) {
      const page = await api.ask<Page<RemoteMail>>(
        'GET',
        this.#at(`/threads/${thread.id}/emails?limit=100${after}`),
      )
      mails.push(...page.data)
      const last = page.data.at(-1)
      if (!page.has_more || !last) break
      after = `&after=${last.id}`
    }
    if (this.#stopped) return []
    const loaded: number[] = []
    const arrivals: Arrival[] = []
    this.#store.transaction(() => {
      const me = this.#row().email.toLowerCase()
      for (const mail of mails) {
        const out = mail.direction === 'outbound'
        const gone = thread.folder === 'trash' || thread.folder === 'spam'
        const place: Place =
          out && !gone ? 'sent' : thread.folder === 'sent' ? 'inbox' : thread.folder
        const folder = this.#store.role(
          this.id,
          FOLDERS.find((one) => one.path === place)?.role as Role,
        )
        if (!folder) continue
        const uid = this.#store.remote(this.id, mail.id, thread.id).id
        const there = this.#store.byUid(this.id, uid)
        if (there) {
          if (there.srv_folder_id !== folder.id) this.#store.serverMoved(there.id, folder.id)
          this.#store.setServerFlags(folder.id, uid, +(mail.read || out), 0)
          continue
        }
        const [from = { name: '', address: '' }] = people([mail.from])
        const to = people(mail.to)
        const sorted = out
          ? 'important'
          : classify({
              from: from.address,
              to: to.map((one) => one.address),
              me,
              subject: mail.subject ?? '',
              headers: {},
              known: this.#store.knows(this.id, from.address),
              replyToMe: mails.some((one) => one.direction === 'outbound'),
            })
        const category = (!out && this.#store.senderCategory(this.id, from.address)) || sorted
        const subject = (mail.subject ?? '').slice(0, 1000).trim()
        const done = this.#store.insert(this.id, folder.id, {
          uid,
          messageId: mail.message_id?.trim() ?? '',
          refs: [],
          threadKey: `resend:${thread.id}`,
          subject,
          from,
          to,
          cc: people(mail.cc),
          replyTo: people(mail.reply_to),
          date: Date.parse(mail.received_at) || Date.now(),
          seen: mail.read || out,
          starred: false,
          answered: false,
          draft: false,
          category,
          sorted,
          mine: out,
          sent: out,
          unsubscribe: '',
          structure: {
            text: [],
            html: [],
            files: mail.attachments.map((file) => ({
              part: file.id,
              name: file.filename ?? 'File',
              type: typeOf(file.filename ?? ''),
              size: file.size ?? 0,
              cid: '',
              inline: false,
              encoding: '',
            })),
          },
          head: readHead({}, null),
        })
        const html = mail.html ?? ''
        this.#store.setBody(done.id, html, mail.text?.trim() ? mail.text : htmlToText(html))
        loaded.push(done.id)
        if (done.fresh && place === 'inbox')
          arrivals.push({
            id: done.id,
            threadId: done.threadId,
            from: from.name || from.address,
            subject,
            category,
            seen: mail.read || out,
          })
      }
    })
    if (loaded.length) this.#hooks.loaded(loaded)
    return arrivals
  }

  pushSoon() {
    clearTimeout(this.#pushTimer)
    if (this.#stopped) return
    this.#pushTimer = setTimeout(() => {
      void this.#push()
        .then(() => this.#hooks.changed(this.id))
        .catch(() => this.sync())
    }, 120)
  }

  async flush() {
    clearTimeout(this.#pushTimer)
    if (this.#store.dirty(this.id).length) await this.#push()
  }

  async #push() {
    const rows = this.#store.dirty(this.id)
    if (!rows.length) return
    const api = await this.#open()
    for (const row of rows) {
      if (row.starred !== row.srv_starred) this.#store.pushedFlags([row.id], 'starred', row.starred)
      if (row.answered !== row.srv_answered)
        this.#store.pushedFlags([row.id], 'answered', row.answered)
    }
    const threads = Map.groupBy(rows, (row) => this.#store.remoteById(row.srv_uid)?.parent ?? '')
    for (const [thread, list] of threads) {
      if (!thread) continue
      const path = this.#at(`/threads/${thread}`)
      const flagged = list.filter((row) => row.seen !== row.srv_seen)
      const read = flagged.every((row) => row.seen)
      const moving = list.filter((row) => row.folder_id !== row.srv_folder_id)
      if (moving.some((row) => row.folder_id === null)) {
        await this.#gone(() => api.ask('DELETE', path))
        const mails = this.#store.remoteIn(this.id, thread)
        this.#store.pushedDelete(
          mails.flatMap((one) => this.#store.byUid(this.id, one.id)?.id ?? []),
        )
        continue
      }
      const folder = this.#target(moving)
      if (flagged.length || folder)
        await this.#gone(() =>
          api.ask('PATCH', path, {
            ...(flagged.length ? { read } : {}),
            ...(folder && { folder }),
          }),
        )
      for (const row of flagged) this.#store.pushedFlags([row.id], 'seen', row.seen)
      for (const row of moving)
        if (row.folder_id !== null) this.#store.pushedMove(row.id, row.folder_id, row.srv_uid)
    }
  }

  #target(moving: Dirty[]) {
    const to = moving.map((row) => row.folder_id !== null && this.#store.folder(row.folder_id))
    const role = to.map((one) => (one ? one.role : null)).find((one) => one && one !== 'sent')
    return FOLDERS.find((one) => one.role === role)?.path
  }

  async #gone(work: () => Promise<unknown>) {
    try {
      await work()
    } catch (error) {
      if ((error as Trouble).status !== 404) throw error
    }
  }

  async send(draft: Draft, html: string, files: { name: string; data: Buffer; type?: string }[]) {
    const api = await this.#open()
    const parent = draft.inReplyTo ? this.#store.uidOf(this.id, draft.inReplyTo) : undefined
    const mail = parent === undefined ? undefined : this.#store.remoteById(parent)
    const { id } = await api.ask<{ id: string }>('POST', this.#at('/drafts'), {
      to: draft.to.map(written),
      ...(draft.cc.length ? { cc: draft.cc.map(written) } : {}),
      ...(draft.bcc.length ? { bcc: draft.bcc.map(written) } : {}),
      subject: draft.subject.trim() || 'No subject',
      html,
      text: htmlToText(html),
      ...(files.length
        ? {
            attachments: files.map((file) => ({
              filename: file.name,
              content: file.data.toString('base64'),
              content_type: file.type ?? typeOf(file.name),
            })),
          }
        : {}),
      ...(mail?.parent ? { thread_id: mail.parent, reply_to_email_id: mail.key } : {}),
    })
    await api
      .ask('POST', this.#at(`/drafts/${id}/send`), {}, { 'idempotency-key': `keni-${id}` })
      .catch((error: unknown) => {
        // A clear no means it didn’t go out. After anything else nobody knows.
        const { status = 0 } = error as Partial<Trouble>
        const no = status >= 400 && status < 500 && status !== 408 && status !== 409
        throw no ? error : Object.assign(error as Error, { begun: true })
      })
    setTimeout(() => void this.sync(), 1500)
  }

  async download(_folderId: number, uid: number, part: string) {
    const mail = this.#store.remoteById(uid)
    const row = this.#store.byUid(this.id, uid)
    if (!mail || !row) throw new Error('This mail is gone.')
    const api = await this.#open()
    const sent = this.#store.folder(row.srv_folder_id)?.role === 'sent'
    return api.file(mail.key, part, !sent)
  }

  async syncFolder(_folderId: number) {
    await this.sync()
  }

  async append(_role: Role, _raw: Buffer, _flags: string[]) {}

  async loadThread(_threadId: string) {
    return false
  }

  async older(_folderId: number) {
    return 0
  }

  async searchServer(_query: string) {
    return 0
  }

  async addFolder(_name: string): Promise<number> {
    throw new Error('Resend inboxes have no own folders. A category works there.')
  }

  async renameFolder(_folderId: number, _name: string): Promise<{ from: string; to: string }[]> {
    throw new Error('Resend inboxes have no own folders.')
  }

  async removeFolder(_folderId: number) {
    throw new Error('Resend inboxes have no own folders.')
  }
}
