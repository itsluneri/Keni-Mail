import type {
  FetchMessageObject,
  ImapFlow,
  ListResponse,
  MailboxObject,
  SearchObject,
} from 'imapflow'
import type { Role, Server, SyncState } from '../shared/types.ts'
import { encryption } from './server.ts'
import {
  meIn,
  ownAddresses,
  type AccountRow,
  type FolderRow,
  type Incoming,
  type Store,
} from './db.ts'
import {
  HEADERS,
  addresses,
  classify,
  messageDate,
  readHeaders,
  readStructure,
  visible,
  type Structure,
  type TextPart,
} from './parse.ts'
import type { SmtpAuth } from './send.ts'
import { gateIn, gateOf, readHead, verified } from './spam.ts'
import { hostOf, siteOf } from '../shared/domain.ts'
import { readQuery } from '../shared/search.ts'
import { decodeText, htmlToText, plainHtml, unflow } from './text.ts'

const PAGE = 200
/** So many mails are moved in one go. */
const AT_ONCE = 100
const BODY_BATCH = 20
const MAX_TEXT = 2_000_000
const BACKFILL: Partial<Record<Role, number>> = { inbox: 5000, sent: 1000, archive: 1000 }
const POLL = 4 * 60_000
const SIGN_IN_AGAIN = 30 * 60_000

const ROLES: Record<string, Role> = {
  '\\Inbox': 'inbox',
  '\\Sent': 'sent',
  '\\Drafts': 'drafts',
  '\\Archive': 'archive',
  '\\All': 'archive',
  '\\Trash': 'trash',
  '\\Junk': 'junk',
}

export type AccountHooks = {
  auth(id: number, fresh: boolean): Promise<SmtpAuth>
  changed(id: number): void
  state(id: number, state: SyncState, error: string): void
  arrived(id: number, messages: Arrival[]): void
  loaded(ids: number[]): void
  caught(id: number, messages: Arrival[]): Arrival[]
  /** The server didn’t take a move, so the mail is back where it was. */
  refused(id: number, count: number, folder: string): void
}

export type Arrival = {
  threadId: string
  from: string
  subject: string
  category: string
  seen: boolean
  id: number
  /** A rule already took care of it. */
  quiet?: boolean
}

/** Loads what talks to mail servers only now, so your mail is on the screen before that. */
export async function imapClient(server: Server, auth: SmtpAuth, watching = false) {
  const { ImapFlow: Flow } = await import('imapflow')
  const client = new Flow({
    host: server.host,
    port: server.port,
    secure: server.security === 'tls',
    doSTARTTLS: server.security === 'starttls',
    auth: auth.accessToken
      ? { user: auth.user, accessToken: auth.accessToken }
      : { user: auth.user, pass: auth.pass ?? '' },
    tls: encryption(server),
    clientInfo: { name: 'Keni Mail' },
    logger: false,
    ...(watching ? { autoIdleDelay: 300 } : { disableAutoIdle: true }),
    connectionTimeout: 20_000,
    greetingTimeout: 15_000,
    socketTimeout: 5 * 60_000,
    maxIdleTime: 5 * 60_000,
  })
  client.on('error', () => {})
  return client
}

/** The server can’t sign anyone in right now. The password is fine. */
const isBusy = (error: unknown) =>
  /^(UNAVAILABLE|INUSE|LIMIT|SERVERBUG)$/i.test(
    (error as { serverResponseCode?: string }).serverResponseCode ?? '',
  )

export function explain(error: unknown, host = '') {
  const it = error as {
    message?: string
    code?: string
    authenticationFailed?: boolean
    responseText?: string
  }
  if (isBusy(error)) return `${host} is busy right now.`
  if (it.authenticationFailed || it.code === 'EAUTH')
    return 'The server didn’t accept that email and password.'
  if (it.code === 'ENOTFOUND' || it.code === 'EDNS') return `There’s no server at ${host}.`
  if (it.code === 'ECONNREFUSED') return `${host} refused the connection. Check the port.`
  if (/TIMEOUT|TIMEDOUT/i.test(it.code ?? '')) return `${host} didn’t answer in time.`
  if (/CERT|SELF_SIGNED|ALTNAME/i.test(it.code ?? ''))
    return `${host} has a certificate that can’t be trusted.`
  if (/SSL routines|WRONG_VERSION_NUMBER|STARTTLS|ETLS/i.test(`${it.code} ${it.message}`))
    return `${host} can’t be reached with SSL on this port. Check the port.`
  return it.responseText || it.message || 'Something went wrong.'
}

const AWAY = ['\\Noselect', '\\NonExistent']
const COPIES = ['\\Flagged', '\\Important']

function shownAs(path: string, delimiter: string) {
  const parts = delimiter ? path.split(delimiter) : [path]
  if (parts.length > 1 && /^(INBOX|\[(Gmail|Google Mail)\])$/i.test(parts[0] ?? '')) parts.shift()
  return parts.join(' / ')
}

function placeFor(list: ListResponse[], name: string) {
  const delimiter = list.find((one) => one.delimiter)?.delimiter || '/'
  const others = list.filter((one) => one.path.toUpperCase() !== 'INBOX')
  const nested =
    others.length > 0 &&
    others.every((one) => one.path.toUpperCase().startsWith(`INBOX${delimiter}`))
  const parts = name.split(' / ').map((part) => part.replaceAll(delimiter, '-'))
  return { delimiter, path: [...(nested ? ['INBOX'] : []), ...parts].join(delimiter) }
}

/** The mails that match. A server that refuses to look says nothing about what is there. */
async function find(client: ImapFlow, what: SearchObject) {
  const found = await client.search(what, { uid: true })
  if (!found) throw new Error('The server is busy right now.')
  return found
}

const usable = (one: ListResponse) => !AWAY.some((flag) => one.flags.has(flag))

export function rolesOf(list: ListResponse[]) {
  const taken = new Set<Role>()
  const rows = list
    .filter((one) => usable(one) && !COPIES.some((flag) => one.flags.has(flag)))
    .map((one) => {
      const role =
        one.path.toUpperCase() === 'INBOX' ? 'inbox' : (ROLES[one.specialUse ?? ''] ?? null)
      const name = shownAs(one.path, one.delimiter)
      return { path: one.path, name, role, sure: one.specialUseSource === 'extension' }
    })
  const wanted = [...rows].sort((a, b) => +b.sure - +a.sure)
  const all = list.find((one) => one.specialUse === '\\All')
  for (const row of wanted) {
    if (!row.role) continue
    const second = row.role === 'archive' && all && row.path !== all.path
    if (taken.has(row.role) || second) row.role = null
    else taken.add(row.role)
  }
  if (!taken.has('archive')) {
    const named = rows.find((row) => !row.role && /^(archive[sd]?|archiv)$/i.test(row.name))
    if (named) named.role = 'archive'
  }
  return rows.map(({ path, name, role }) => ({ path, name, role }))
}

/** What is kept about a mail. */
export function incoming(
  store: Store,
  message: FetchMessageObject,
  folder: Pick<FolderRow, 'role'>,
  me: AccountRow,
  gate: string | null,
): Incoming {
  const headers = readHeaders(message.headers)
  const envelope = message.envelope ?? {}
  const from = addresses(envelope.from)[0] ?? { name: '', address: '' }
  const to = addresses(envelope.to)
  const cc = addresses(envelope.cc)
  const head = readHead(headers, gate)
  const mineAll = ownAddresses(me)
  const own = mineAll.includes(from.address)
  const written = folder.role === 'sent' || folder.role === 'drafts'
  const filed = folder.role !== 'inbox' && folder.role !== 'junk'
  const unmarked = !headers['authentication-results'] && !headers['received-spf']
  const mine = own && (written || verified(head, from.address) || (filed && unmarked))
  const parents = [
    ...(headers.references?.match(/<[^<>\s]+>/g) ?? []),
    ...(envelope.inReplyTo?.match(/<[^<>\s]+>/g) ?? []),
  ]
  const refs = [...new Set(parents)]
  const sorted = mine
    ? 'important'
    : classify({
        from: from.address,
        to: [...to, ...cc].map((one) => one.address),
        me:
          meIn(
            me,
            [...to, ...cc].map((who) => who.address),
          ) || me.email,
        subject: envelope.subject ?? '',
        headers,
        known: store.knows(me.id, from.address),
        replyToMe: store.wroteAny(me.id, refs),
      })
  const category = (!mine && store.senderCategory(me.id, from.address)) || sorted
  return {
    uid: message.uid,
    messageId: envelope.messageId?.trim() ?? '',
    refs,
    threadKey: message.threadId ? `server:${message.threadId}` : '',
    subject: visible(envelope.subject ?? '')
      .slice(0, 1000)
      .trim(),
    from,
    to,
    cc,
    replyTo: addresses(envelope.replyTo),
    date: messageDate(message, folder.role === 'inbox'),
    seen: !!message.flags?.has('\\Seen'),
    starred: !!message.flags?.has('\\Flagged'),
    answered: !!message.flags?.has('\\Answered'),
    draft: !!message.flags?.has('\\Draft') || folder.role === 'drafts',
    category,
    sorted,
    mine,
    sent: folder.role === 'sent',
    unsubscribe: headers['list-unsubscribe'] ?? '',
    structure: readStructure(message.bodyStructure),
    head,
  }
}

/** The words of a mail, out of the parts that hold them. */
export function wordsOf(parts: Structure, get: (part: string) => Buffer | undefined) {
  const read = (part: TextPart) => {
    const text = decodeText(get(part.part) ?? Buffer.alloc(0), part.encoding, part.charset)
    return part.flowed ? unflow(text, part.delSp) : text
  }
  const html = parts.html
    .map((part) => (part.plain ? plainHtml(read(part)) : read(part)))
    .join('\n')
  const text = parts.text.map(read).join('\n').replace(/\r\n/g, '\n')
  return { html, text: text.trim() ? text : htmlToText(html) }
}

/** How much it gets at once, and how far it goes back by itself. A phone wants less than a computer. */
export type Pace = { page?: number; backfill?: Partial<Record<Role, number>> }

export class AccountSync {
  readonly #page: number
  readonly #goals: Partial<Record<Role, number>>
  readonly id: number
  #store: Store
  #hooks: AccountHooks
  #work: ImapFlow | null = null
  #idle: ImapFlow | null = null
  #waiting: (() => Promise<void>)[] = []
  #working: Promise<void> | null = null
  #tried = new Map<string, number>()
  #timer: NodeJS.Timeout | undefined
  #pushTimer: NodeJS.Timeout | undefined
  #retry = 0
  #stopped = false
  #halt = Promise.withResolvers<never>()
  #round: Promise<void> | null = null
  #again = false
  #ready = false

  constructor(id: number, store: Store, hooks: AccountHooks, pace: Pace = {}) {
    this.#page = pace.page ?? PAGE
    this.#goals = pace.backfill ?? BACKFILL
    this.id = id
    this.#store = store
    this.#hooks = hooks
    this.#halt.promise.catch(() => {})
  }

  #row(): AccountRow {
    const row = this.#store.account(this.id)
    if (!row) throw new Error('This account is gone.')
    return row
  }

  start() {
    void this.sync()
  }

  async stop() {
    this.#stopped = true
    this.#halt.reject(new Error('This account is closed.'))
    clearTimeout(this.#timer)
    clearTimeout(this.#pushTimer)
    clearTimeout(this.#soonTimer)
    this.#work?.close()
    this.#idle?.close()
    this.#work = null
    this.#idle = null
    await this.#working
    await this.#round
  }

  restart() {
    this.#retry = 0
    this.#work?.close()
    this.#idle?.close()
    this.#work = null
    this.#idle = null
    void this.sync()
  }

  async #connect(server: Server, watching = false) {
    for (const fresh of [false, true]) {
      const auth = await Promise.race([this.#hooks.auth(this.id, fresh), this.#halt.promise])
      const client = await imapClient(server, auth, watching)
      try {
        await Promise.race([client.connect(), this.#halt.promise])
        return client
      } catch (error) {
        client.close()
        const failed = (error as { authenticationFailed?: boolean }).authenticationFailed
        if (!failed || !auth.accessToken || fresh) throw error
      }
    }
    throw new Error('Could not connect')
  }

  run<T>(job: (client: ImapFlow) => Promise<T>, urgent = false): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const task = async () => {
        try {
          if (this.#stopped) throw new Error('This account is closed.')
          if (!this.#work?.usable) this.#work = await this.#connect(this.#row().imap)
          resolve(await job(this.#work))
        } catch (error) {
          reject(error)
        }
      }
      if (urgent) this.#waiting.unshift(task)
      else this.#waiting.push(task)
      this.#working ??= this.#drain()
    })
  }

  async #drain() {
    await Promise.resolve()
    for (let next = this.#waiting.shift(); next; next = this.#waiting.shift()) await next()
    this.#working = null
  }

  sync(): Promise<void> {
    if (this.#round) {
      this.#again = true
      return this.#round
    }
    this.#round = this.#cycle().finally(() => {
      this.#round = null
      if (this.#again && !this.#stopped) {
        this.#again = false
        void this.sync()
      }
    })
    return this.#round
  }

  async #cycle() {
    clearTimeout(this.#timer)
    if (this.#stopped) return
    this.#hooks.state(this.id, this.#ready ? 'syncing' : 'connecting', '')
    try {
      await this.run((client) => this.#folders(client))
      this.#hooks.state(this.id, 'syncing', '')
      await this.#push()
      const first = !this.#ready
      if (first) await this.#learnGate()
      for (const role of ['inbox', 'sent', 'drafts', 'archive', 'junk', 'trash'] as const) {
        const folder = this.#store.role(this.id, role)
        if (!folder) continue
        await this.syncFolder(folder.id)
        if (role === 'sent') {
          this.#store.promoteKnown(this.id)
          this.#hooks.changed(this.id)
        }
      }
      for (const folder of this.#store.folders(this.id))
        if (!folder.role && folder.low_uid !== null)
          await this.syncFolder(folder.id).catch(() => {})
      this.#ready = true
      this.#retry = 0
      this.#hooks.state(this.id, 'ready', '')
      // Some servers only allow one connection. Then the next look has to be enough.
      if (!this.#idle?.usable) await this.#watch().catch(() => {})
      if (this.#stopped) return
      if (first)
        void this.#heads()
          .catch(() => {})
          .then(() => this.#backfill())
      this.#timer = setTimeout(() => void this.sync(), POLL)
    } catch (error) {
      if (this.#stopped) return
      const it = error as { authenticationFailed?: boolean; expired?: boolean }
      const auth = (!!it.authenticationFailed && !isBusy(error)) || !!it.expired
      const host = this.#store.account(this.id)?.imap.host ?? ''
      this.#hooks.state(this.id, auth ? 'auth' : 'offline', explain(error, host))
      if (it.expired) return
      const wait = auth ? SIGN_IN_AGAIN : Math.min(5 * 60_000, 4000 * 2 ** this.#retry++)
      this.#timer = setTimeout(() => void this.sync(), wait)
    }
  }

  /** Opens a folder, but not if the server numbered its mail anew since the last look. */
  async #enter(client: ImapFlow, folder: FolderRow) {
    const box =
      client.mailbox && client.mailbox.path === folder.path
        ? client.mailbox
        : await client.mailboxOpen(folder.path)
    if (!folder.uidvalidity || String(box.uidValidity) === folder.uidvalidity) return
    if (!this.#round) void this.sync()
    throw new Error('This folder changed on the server. Try again in a moment.')
  }

  async #folders(client: ImapFlow) {
    let rows = rolesOf(await client.list())
    const missing = (['archive', 'trash', 'sent'] as const).filter(
      (role) => !rows.some((row) => row.role === role),
    )
    if (missing.length) {
      const names = { archive: 'Archive', trash: 'Trash', sent: 'Sent' }
      const nested = rows.find((row) => /^INBOX[./]/.test(row.path))
      for (const role of missing) {
        const path = nested ? `INBOX${nested.path[5]}${names[role]}` : names[role]
        await client.mailboxCreate(path).catch(() => {})
      }
      rows = rolesOf(await client.list())
      for (const role of missing) {
        const made = rows.find((row) => !row.role && row.name === names[role])
        if (made && !rows.some((row) => row.role === role)) made.role = role
      }
    }
    this.#store.setFolders(this.id, rows)
  }

  #free(list: ListResponse[], path: string, but = '') {
    const taken = list.some(
      (one) => usable(one) && one.path !== but && one.path.toLowerCase() === path.toLowerCase(),
    )
    if (taken) throw new Error('There’s a folder with that name already.')
  }

  #own(folderId: number) {
    const folder = this.#store.folder(folderId)
    if (!folder) throw new Error('This folder is gone.')
    if (folder.role) throw new Error('Keni Mail needs this mailbox.')
    return folder
  }

  addFolder(name: string) {
    return this.run(async (client) => {
      const list = await client.list()
      const { path } = placeFor(list, name)
      this.#free(list, path)
      const made = await client.mailboxCreate(path)
      await this.#folders(client)
      const folder = this.#store.folders(this.id).find((one) => one.path === made.path)
      if (!folder) throw new Error('The server didn’t make this folder.')
      return folder.id
    }, true)
  }

  renameFolder(folderId: number, name: string) {
    return this.run(async (client) => {
      const folder = this.#own(folderId)
      const list = await client.list()
      const { path, delimiter } = placeFor(list, name)
      if (path === folder.path) return []
      this.#free(list, path, folder.path)
      const { newPath } = await client.mailboxRename(folder.path, path)
      const moved = this.#store
        .folders(this.id)
        .filter((one) => one.path === folder.path || one.path.startsWith(folder.path + delimiter))
        .map((one) => ({ from: one.path, to: newPath + one.path.slice(folder.path.length) }))
      this.#store.movePaths(this.id, moved)
      await this.#folders(client)
      return moved
    }, true)
  }

  async removeFolder(folderId: number) {
    await this.flush()
    const archiveId = await this.run(async (client) => {
      const folder = this.#own(folderId)
      const list = await client.list()
      const { delimiter } = placeFor(list, '')
      if (list.some((one) => one.path.startsWith(folder.path + delimiter)))
        throw new Error(`“${folder.name}” has folders inside. Delete those first.`)
      const archive = this.#store.role(this.id, 'archive')
      if (!archive) throw new Error('This account has no Archive that could keep the mail.')
      let left = (await client.mailboxOpen(folder.path)).exists
      for (let n = 0; left && n < 3; n++) {
        if (!(await client.messageMove('1:*', archive.path)))
          throw new Error('The mail didn’t move to Archive, so the folder stays.')
        left = (await client.mailboxOpen(folder.path)).exists
      }
      if (left) throw new Error('New mail keeps coming in, so the folder stays. Try again later.')
      await client.mailboxDelete(folder.path)
      this.#store.dropFolder(folder.id)
      return archive.id
    }, true)
    await this.syncFolder(archiveId).catch(() => {})
  }

  async #learnGate() {
    const inbox = this.#store.role(this.id, 'inbox')
    if (!inbox || inbox.low_uid === null) return
    if (gateOf(this.#row().imap.host) !== undefined || this.#store.gate(this.id)) return
    await this.run(async (client) => {
      const box = await client.mailboxOpen(inbox.path)
      if (!box.exists) return
      const list = await client.fetchAll(`${Math.max(1, box.exists - this.#page + 1)}:*`, {
        uid: true,
        envelope: true,
        headers: ['authentication-results'],
      })
      this.#store.transaction(() => this.#gate('inbox', list))
    })
  }

  async #watch() {
    this.#idle?.close()
    const client = await this.#connect(this.#row().imap, true)
    this.#idle = client
    const poke = () => this.#soon()
    client.on('exists', poke)
    client.on('expunge', poke)
    client.on('flags', poke)
    client.on('close', () => {
      if (this.#idle !== client || this.#stopped) return
      this.#idle = null
      this.#timer = setTimeout(() => void this.sync(), 3000)
    })
    const inbox = this.#store.role(this.id, 'inbox')
    const box = await client.mailboxOpen(inbox?.path ?? 'INBOX')
    if (inbox && box.uidNext > (this.#store.uids(inbox.id).at(-1) ?? 0) + 1) poke()
  }

  #soonTimer: NodeJS.Timeout | undefined
  #soon() {
    clearTimeout(this.#soonTimer)
    if (this.#stopped) return
    this.#soonTimer = setTimeout(() => {
      if (this.#stopped) return
      const inbox = this.#store.role(this.id, 'inbox')
      if (inbox) void this.syncFolder(inbox.id).catch(() => this.sync())
    }, 250)
  }

  async syncFolder(folderId: number) {
    const fresh = await this.run(async (client) => {
      const folder = this.#store.folder(folderId)
      if (!folder) return []
      return this.#pull(client, folder)
    })
    // Rules and notifications only get this one chance, so a lost connection has to wait for them.
    const broke = await this.loadBodies(folderId, 150).then(
      () => null,
      (error: Error) => ({ error }),
    )
    if (this.#stopped) return
    if (!broke) this.#store.dropUnplaced(folderId)
    this.#hooks.changed(this.id)
    const folder = this.#store.folder(folderId)
    if (fresh.length && folder?.role === 'inbox')
      this.#hooks.arrived(this.id, this.#hooks.caught(this.id, fresh))
    if (broke) throw broke.error
  }

  async #pull(client: ImapFlow, folder: FolderRow): Promise<Arrival[]> {
    const box = await client.mailboxOpen(folder.path)
    const validity = String(box.uidValidity)
    if (folder.uidvalidity && folder.uidvalidity !== validity) {
      this.#store.resetFolder(folder.id)
      folder.low_uid = null
      folder.modseq = null
    }
    const modseq = box.highestModseq ? String(box.highestModseq) : null
    let arrivals: Arrival[] = []
    if (folder.low_uid === null) {
      if (box.exists > 0) {
        const from = Math.max(1, box.exists - this.#page + 1)
        const got = await this.#fetch(client, folder, `${from}:*`, false)
        if (got.uids.length) this.#store.saveFolder(folder.id, { low_uid: Math.min(...got.uids) })
      }
      this.#store.saveFolder(folder.id, { complete: +(box.exists <= this.#page) })
      if (box.exists === 0) this.#store.saveFolder(folder.id, { low_uid: 1 })
    } else {
      arrivals = await this.#refresh(client, folder, box)
    }
    this.#store.saveFolder(folder.id, { uidvalidity: validity, modseq })
    return arrivals
  }

  async #refresh(client: ImapFlow, folder: FolderRow, box: MailboxObject) {
    const low = folder.low_uid ?? 1
    const known = this.#store.uids(folder.id)
    const high = known.at(-1) ?? 0
    const arrivals: Arrival[] = []
    if (box.exists > 0 && box.uidNext > high + 1) {
      const got = await this.#fetch(client, folder, `${high + 1}:*`, true, high)
      arrivals.push(...got.arrivals)
    }
    if (!known.length) return arrivals
    const present = new Set<number>()
    if (box.exists > 0) {
      const old = known.filter((uid) => uid < low)
      if (box.highestModseq && folder.modseq) {
        if (String(box.highestModseq) !== folder.modseq) {
          const changed = await client.fetchAll(
            `1:${high}`,
            { uid: true, flags: true },
            { uid: true, changedSince: BigInt(folder.modseq) },
          )
          for (const one of changed) this.#flags(folder.id, one)
        }
        for (const uid of await find(client, { uid: `${low}:*` })) present.add(uid)
      } else {
        for (const one of await client.fetchAll(
          `${low}:*`,
          { uid: true, flags: true },
          { uid: true },
        )) {
          present.add(one.uid)
          this.#flags(folder.id, one)
        }
      }
      if (old.length) for (const uid of await find(client, { uid: old.join(',') })) present.add(uid)
    }
    const have = new Set(known)
    const missed = [...present].filter((uid) => uid >= low && uid <= high && !have.has(uid))
    for (let at = 0; at < missed.length; at += this.#page) {
      const some = missed.slice(at, at + this.#page).join(',')
      arrivals.push(...(await this.#fetch(client, folder, some, true)).arrivals)
    }
    const gone = known.filter((uid) => !present.has(uid))
    if (gone.length) this.#store.vanish(folder.id, gone)
    return arrivals
  }

  #flags(folderId: number, message: FetchMessageObject) {
    if (!message.flags) return
    this.#store.setServerFlags(
      folderId,
      message.uid,
      +message.flags.has('\\Seen'),
      +message.flags.has('\\Flagged'),
    )
  }

  async #fetch(client: ImapFlow, folder: FolderRow, range: string, uid: boolean, above = 0) {
    const threads = client.capabilities.has('X-GM-EXT-1') || client.capabilities.has('OBJECTID')
    const list = await client.fetchAll(
      range,
      {
        uid: true,
        flags: true,
        envelope: true,
        internalDate: true,
        size: true,
        bodyStructure: true,
        headers: HEADERS,
        ...(threads ? { threadId: true } : {}),
      },
      { uid },
    )
    const me = this.#row()
    const arrivals: Arrival[] = []
    const uids: number[] = []
    this.#store.transaction(() => {
      const gate = this.#gate(folder.role, list)
      for (const message of list) {
        if (message.uid <= above) continue
        uids.push(message.uid)
        const input = incoming(this.#store, message, folder, me, gate)
        const saved = this.#store.insert(this.id, folder.id, input)
        if (saved.fresh)
          arrivals.push({
            id: saved.id,
            threadId: saved.threadId,
            from: input.from.name || input.from.address,
            subject: input.subject,
            category: input.category,
            seen: input.seen || input.mine,
          })
      }
    })
    this.#hooks.changed(this.id)
    return { uids, arrivals }
  }

  #gate(role: Role | null, list: FetchMessageObject[]) {
    const known = gateOf(this.#row().imap.host)
    if (known !== undefined) return known
    if (role === 'inbox')
      for (const one of list) {
        const site = siteOf(hostOf(addresses(one.envelope?.from)[0]?.address ?? ''))
        if (site) this.#store.sawGate(this.id, gateIn(readHeaders(one.headers)) ?? '', site)
      }
    return this.#store.gate(this.id)
  }

  async loadBodies(folderId: number, limit: number) {
    const rows = this.#store.missingBodies(folderId, limit)
    let got = 0
    for (let at = 0; at < rows.length; at += BODY_BATCH) {
      const batch = rows.slice(at, at + BODY_BATCH)
      got += await this.#bodies(folderId, batch)
      this.#hooks.changed(this.id)
    }
    return got
  }

  async loadThread(threadId: string) {
    if (Date.now() - (this.#tried.get(threadId) ?? 0) < 20_000) return false
    const folders = Map.groupBy(this.#store.unloaded(threadId), (row) => row.srv_folder_id)
    if (!folders.size) return false
    this.#tried.set(threadId, Date.now())
    for (const [folderId, rows] of folders) await this.#bodies(folderId, rows, true)
    return true
  }

  async #bodies(
    folderId: number,
    rows: { id: number; srv_uid: number; structure: string; tries: number }[],
    urgent = false,
  ) {
    const folder = this.#store.folder(folderId)
    let done = 0
    if (!folder || !rows.length) return done
    const groups = new Map<string, { id: number; uid: number; parts: Structure; tries: number }[]>()
    for (const row of rows) {
      const parts = JSON.parse(row.structure) as Structure
      const key = [...new Set([...parts.text, ...parts.html].map((one) => one.part))].join(',')
      groups.set(key, [
        ...(groups.get(key) ?? []),
        { id: row.id, uid: row.srv_uid, parts, tries: row.tries },
      ])
    }
    for (const [key, list] of groups) {
      const got = new Map<number, FetchMessageObject>()
      if (key)
        await this.run(async (client) => {
          await this.#enter(client, folder)
          for (const one of await client.fetchAll(
            list.map((item) => item.uid).join(','),
            {
              uid: true,
              bodyParts: key
                .split(',')
                .map((part) => ({ key: part, start: 0, maxLength: MAX_TEXT })),
            },
            { uid: true },
          ))
            got.set(one.uid, one)
        }, urgent)
      if (this.#stopped) return done
      const arrived = key ? list.filter((item) => got.has(item.uid)) : list
      done += arrived.length
      const calm = arrived.filter((item) => !item.tries)
      const odd = arrived.filter((item) => item.tries)
      for (const some of [calm, ...odd.map((item) => [item])])
        try {
          this.#read(some, got)
        } catch {
          // One of them can’t be read. The others still can.
          for (const item of some.length > 1 ? some : [])
            try {
              this.#read([item], got)
            } catch {}
        }
    }
    return done
  }

  #read(
    list: { id: number; uid: number; parts: Structure; tries: number }[],
    got: Map<number, FetchMessageObject>,
  ) {
    if (list.length) {
      const done = list.map((item) => item.id)
      this.#store.trying(done)
      this.#store.transaction(() => {
        for (const item of list) {
          const found = got.get(item.uid)
          if (this.#store.tries(item.id) > 2) {
            this.#store.setBody(item.id, '', 'Keni Mail couldn’t read this message.')
            continue
          }
          const { html, text } = wordsOf(item.parts, (part) =>
            found?.bodyParts?.get(part.toLowerCase()),
          )
          this.#store.setBody(item.id, html, text)
        }
      })
      this.#hooks.loaded(done)
      this.#store.settled(done)
    }
  }

  async #heads() {
    for (const role of ['junk', 'inbox', 'archive'] as const) {
      const folder = this.#store.role(this.id, role)
      while (folder && !this.#stopped) {
        const rows = this.#store.missingHeads(folder.id, this.#page)
        if (!rows.length) break
        const list = await this.run(async (client) => {
          await this.#enter(client, folder)
          return client.fetchAll(
            rows.map((row) => row.srv_uid).join(','),
            { uid: true, headers: HEADERS, envelope: true },
            { uid: true },
          )
        })
        if (this.#stopped) return
        const found = new Map(list.map((one) => [one.uid, one]))
        this.#store.transaction(() => {
          const gate = this.#gate(role, list)
          for (const row of rows) {
            const one = found.get(row.srv_uid)
            this.#store.setHead(row.id, one ? readHead(readHeaders(one.headers), gate) : null)
          }
        })
        this.#hooks.loaded(rows.map((row) => row.id))
        this.#hooks.changed(this.id)
      }
    }
  }

  async headersOf(folderId: number, uid: number) {
    const folder = this.#store.folder(folderId)
    if (!folder) return {}
    return this.run(async (client) => {
      await this.#enter(client, folder)
      const [found] = await client.fetchAll(
        String(uid),
        { uid: true, headers: HEADERS },
        { uid: true },
      )
      return readHeaders(found?.headers)
    })
  }

  /** Who is in Bcc of a draft. Only the server knows for one from another device. */
  async bccOf(folderId: number, uid: number) {
    const folder = this.#store.folder(folderId)
    if (!folder) return null
    return this.run(async (client) => {
      await this.#enter(client, folder)
      const [found] = await client.fetchAll(
        String(uid),
        { uid: true, envelope: true },
        { uid: true },
      )
      return found ? addresses(found.envelope?.bcc) : null
    }, true)
  }

  async older(folderId: number) {
    const count = await this.run(async (client) => {
      const folder = this.#store.folder(folderId)
      if (!folder || folder.complete || !folder.low_uid || folder.low_uid <= 1) return 0
      await client.mailboxOpen(folder.path)
      const found = await find(client, { uid: `1:${folder.low_uid - 1}` })
      const all = found.sort((a, b) => a - b)
      const batch = all.slice(-this.#page)
      if (batch.length) await this.#fetch(client, folder, `${batch[0]}:${batch.at(-1)}`, true)
      this.#store.saveFolder(folderId, {
        low_uid: batch[0] ?? 1,
        complete: +(all.length <= this.#page),
      })
      return batch.length
    })
    if (count) void this.loadBodies(folderId, this.#page).catch(() => {})
    return count
  }

  async #backfill() {
    for (const [role, target] of Object.entries(this.#goals) as [Role, number][]) {
      if (this.#stopped) return
      const folder = this.#store.role(this.id, role)
      if (!folder) continue
      try {
        while (!this.#stopped && this.#store.uids(folder.id).length < target)
          if (!(await this.older(folder.id))) break
        while (!this.#stopped && this.#store.missingBodies(folder.id, 1).length)
          if (!(await this.loadBodies(folder.id, 100))) break
      } catch {
        return
      }
    }
  }

  /** Deletes everything in Trash or Spam on the server, also what isn’t downloaded here. */
  async emptyFolder(folderId: number) {
    const folder = this.#store.folder(folderId)
    if (!folder) return
    // Mail that was just taken out again has to leave first.
    await this.#push(true)
    await this.run(async (client) => {
      const box = await client.mailboxOpen(folder.path)
      if (!box.exists) return
      const stays = new Set(this.#store.leaving(folderId))
      const all = await find(client, { all: true })
      const gone = all.filter((uid) => !stays.has(uid))
      for (let at = 0; at < gone.length; at += 500)
        await client.messageDelete(gone.slice(at, at + 500).join(','), { uid: true })
    }, true)
    await this.syncFolder(folderId)
  }

  async searchServer(query: string) {
    const it = readQuery(query)
    const words = [...it.words, ...it.from, ...it.to, ...it.subject].join('')
    if (words.length < 2 && !it.after && !it.before && !it.larger) return 0
    const day = (at: number) => {
      const date = new Date(at)
      return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('/')
    }
    const said = (key: string, list: string[]) => list.map((one) => `${key}"${one}"`)
    const gmraw = [
      ...it.words.map((one) => (one.includes(' ') ? `"${one}"` : one)),
      ...said('from:', it.from),
      ...said('to:', it.to),
      ...said('subject:', it.subject),
      ...said('filename:', it.names),
      it.after ? `after:${day(it.after)}` : '',
      it.before ? `before:${day(it.before)}` : '',
      it.larger ? `larger:${it.larger}` : '',
      it.files ? 'has:attachment' : '',
    ]
      .filter(Boolean)
      .join(' ')
    const plain = {
      ...(it.words.length ? { text: it.words.join(' ') } : {}),
      ...(it.from[0] ? { from: it.from[0] } : {}),
      ...(it.to[0] ? { to: it.to[0] } : {}),
      ...(it.subject[0] ? { subject: it.subject[0] } : {}),
      ...(it.after ? { sentSince: new Date(it.after) } : {}),
      ...(it.before ? { sentBefore: new Date(it.before) } : {}),
      ...(it.larger ? { larger: it.larger } : {}),
    }
    let added = 0
    for (const role of ['inbox', 'archive'] as const) {
      const folder = this.#store.role(this.id, role)
      if (!folder) continue
      added += await this.run(async (client) => {
        await client.mailboxOpen(folder.path)
        const gmail = client.capabilities.has('X-GM-EXT-1')
        const found = await client.search(gmail ? { gmraw } : plain, { uid: true })
        const known = new Set(this.#store.uids(folder.id))
        const wanted = (found || []).filter((uid) => !known.has(uid)).slice(-60)
        if (wanted.length) await this.#fetch(client, folder, wanted.join(','), true)
        return wanted.length
      })
      await this.loadBodies(folder.id, 80)
    }
    return added
  }

  async download(folderId: number, uid: number, part: string, limit = Infinity) {
    return this.run(async (client) => {
      const folder = this.#store.folder(folderId)
      if (!folder) throw new Error('This message is gone.')
      await this.#enter(client, folder)
      const file = await client.download(String(uid), part, {
        uid: true,
        decodeText: false,
        ...(Number.isFinite(limit) ? { maxBytes: limit } : {}),
      })
      if (!file.content) throw new Error('The server no longer has this file.')
      const chunks: Buffer[] = []
      for await (const chunk of file.content) chunks.push(chunk as Buffer)
      return Buffer.concat(chunks)
    }, true)
  }

  async append(role: Role, raw: Buffer, flags: string[]) {
    const folder = this.#store.role(this.id, role)
    if (folder) await this.run((client) => client.append(folder.path, raw, flags))
  }

  pushSoon() {
    clearTimeout(this.#pushTimer)
    this.#pushTimer = setTimeout(() => {
      void this.#push().catch(() => this.sync())
    }, 120)
  }

  async flush() {
    clearTimeout(this.#pushTimer)
    if (this.#store.dirty(this.id).length) await this.#push(true)
  }

  async #push(urgent = false) {
    const touched = await this.run(async (client) => {
      const rows = this.#store.dirty(this.id)
      const bySource = Map.groupBy(rows, (row) => row.srv_folder_id)
      const targets = new Set<number>()
      for (const [sourceId, list] of bySource) {
        const source = this.#store.folder(sourceId)
        if (!source) continue
        const box = await client.mailboxOpen(source.path)
        // The numbers mean other mail now. The next look sorts that out.
        if (source.uidvalidity && String(box.uidValidity) !== source.uidvalidity) continue
        /** False when the server said no. A lost connection throws, so it’s tried again. */
        const took = (answer: unknown) => {
          if (!answer && !client.usable) throw new Error('The connection was lost.')
          return !!answer
        }
        for (const [column, server, flag] of [
          ['seen', 'srv_seen', '\\Seen'],
          ['starred', 'srv_starred', '\\Flagged'],
          ['answered', 'srv_answered', '\\Answered'],
        ] as const) {
          for (const value of [1, 0]) {
            const some = list.filter((row) => row[column] !== row[server] && row[column] === value)
            if (!some.length) continue
            const range = some.map((row) => row.srv_uid).join(',')
            const fine = took(
              value
                ? await client.messageFlagsAdd(range, [flag], { uid: true })
                : await client.messageFlagsRemove(range, [flag], { uid: true }),
            )
            if (!fine && column !== 'answered')
              this.#store.refusedFlags(
                some.map((row) => row.id),
                column === 'seen' ? ['read', 'unread'] : ['star', 'unstar'],
              )
            this.#store.pushedFlags(
              some.map((row) => row.id),
              column,
              value,
            )
          }
        }
        const moving = Map.groupBy(
          list.filter((row) => row.folder_id !== row.srv_folder_id),
          (row) => row.folder_id,
        )
        // Not too many at once. If the server says no or the line breaks, that only concerns this part.
        const parts = [...moving].flatMap(([targetId, list]) =>
          Array.from(
            { length: Math.ceil(list.length / AT_ONCE) },
            (_, n) => [targetId, list.slice(n * AT_ONCE, (n + 1) * AT_ONCE)] as const,
          ),
        )
        for (const [targetId, some] of parts) {
          const range = some.map((row) => row.srv_uid).join(',')
          const giveBack = (where: string) => {
            this.#store.putBack(some.map((row) => row.id))
            this.#hooks.refused(this.id, some.length, where)
            this.#hooks.changed(this.id)
          }
          if (targetId === null) {
            if (took(await client.messageDelete(range, { uid: true })))
              this.#store.pushedDelete(some.map((row) => row.id))
            else giveBack('')
            continue
          }
          const target = this.#store.folder(targetId)
          if (!target) continue
          const done = await client.messageMove(range, target.path, { uid: true })
          if (!took(done) || !done) {
            giveBack(target.name)
            continue
          }
          for (const row of some)
            this.#store.pushedMove(row.id, targetId, done.uidMap?.get(row.srv_uid) ?? null)
          if (target.low_uid === null || some.some((row) => !done.uidMap?.has(row.srv_uid)))
            targets.add(targetId)
        }
      }
      return targets
    }, urgent)
    for (const id of touched) await this.syncFolder(id)
  }
}
