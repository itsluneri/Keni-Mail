import { randomUUID } from 'node:crypto'
import type { Role } from '../shared/types.ts'
import { incoming, wordsOf, type AccountHooks, type Arrival } from './account.ts'
import type { Cloudflare, House, Refusal } from './cloudflare.ts'
import type { AccountRow, Dirty, Store } from './db.ts'
import { NEXT } from './house.ts'
import { readMime } from './mime.ts'
import { readHeaders } from './parse.ts'
import { gateOf } from './spam.ts'

const EVERY = 30_000
/** Cloudflare takes 1200 questions in five minutes, and the rest of the app has some too. */
const GAP = 300
const PAGE = 500
/** What a question can have in it at most is 100. */
const SOME = 90
/** New mail can take a minute until it can be read. After a day it isn’t coming anymore. */
const LATE = 24 * 3_600_000

/** Which server it is, as far as the rest of the app is concerned. */
export const PLACE = { host: 'api.cloudflare.com', port: 443, security: 'tls' } as const

const FOLDERS = [
  { path: 'inbox', name: 'Inbox', role: 'inbox' },
  { path: 'sent', name: 'Sent', role: 'sent' },
  { path: 'archive', name: 'Archive', role: 'archive' },
  { path: 'spam', name: 'Spam', role: 'junk' },
  { path: 'trash', name: 'Trash', role: 'trash' },
] as const
const GONE = 'gone'

type Kept = {
  id: string
  came: number
  folder: string
  seen: number
  starred: number
  answered: number
  rev: number
}

/** How far a mailbox has been read. */
export const seenKey = (id: number) => `own:${id}`

/** A mailbox in the user’s own Cloudflare account. */
export class OwnSync {
  readonly id: number
  #store: Store
  #hooks: AccountHooks
  #open: () => Promise<{ cloud: Cloudflare; house: House }>
  #gap: number
  #timer: NodeJS.Timeout | undefined
  #pushTimer: NodeJS.Timeout | undefined
  #round: Promise<void> | null = null
  #stopped = false
  #ready = false
  /** Somebody who opens one file of a mail often opens the next one too. */
  #last: { uid: number; raw: Buffer } | null = null

  constructor(
    id: number,
    store: Store,
    hooks: AccountHooks,
    open: () => Promise<{ cloud: Cloudflare; house: House }>,
    gap = GAP,
  ) {
    this.id = id
    this.#store = store
    this.#hooks = hooks
    this.#open = open
    this.#gap = gap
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
    clearTimeout(this.#timer)
    clearTimeout(this.#pushTimer)
    await Promise.race([this.#round, new Promise((done) => setTimeout(done, 500))])
  }

  restart() {
    this.#ready = false
    void this.#again()
  }

  /** Whatever it looks at right now may be from before, so it looks once more after that. */
  async #again() {
    await this.#round
    await this.sync()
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
      if (!this.#ready) this.#store.setFolders(this.id, [...FOLDERS])
      await this.#push()
      await this.#pull()
      if (this.#stopped) return
      for (const { role } of FOLDERS) {
        const folder = this.#store.role(this.id, role)
        if (folder) this.#store.saveFolder(folder.id, { low_uid: 1, complete: 1 })
      }
      this.#ready = true
      this.#hooks.state(this.id, 'ready', '')
    } catch (error) {
      if (this.#stopped) return
      const { status = 0, message } = error as Refusal
      this.#hooks.state(
        this.id,
        [401, 403, 404].includes(status) ? 'auth' : 'offline',
        message || 'Something went wrong.',
      )
      this.#ready = false
    }
  }

  /** Everything that changed after `rev`. Mails that changed together have the same one and stay together. */
  async #changes(rev: number) {
    const { cloud, house } = await this.#open()
    const out: Kept[] = []
    for (let size = PAGE; ;) {
      const page = await cloud.sql<Kept>(
        house,
        `SELECT id, came, folder, seen, starred, answered, rev FROM mail
         WHERE box = ? AND rev > ? ORDER BY rev LIMIT ?`,
        [this.#row().email, rev, size],
      )
      const last = page.at(-1)?.rev ?? rev
      if (page.length < size) return [...out, ...page]
      const whole = page.filter((one) => one.rev < last)
      // All of them changed together, so it takes a bigger page.
      if (!whole.length) {
        size *= 2
        continue
      }
      out.push(...whole)
      rev = whole.at(-1)!.rev
    }
  }

  async #pull() {
    const key = seenKey(this.id)
    const since = Number(this.#store.note(key)) || 0
    const first = this.#store.role(this.id, 'inbox')?.low_uid === null
    const all = await this.#changes(since)
    if (this.#stopped || !all.length) return
    const fresh: Kept[] = []
    this.#store.transaction(() => {
      for (const one of all) if (!this.#known(one)) fresh.push(one)
    })
    if (fresh.length < all.length) this.#hooks.changed(this.id)
    if (fresh.length && first) this.#hooks.state(this.id, 'syncing', '')
    const { cloud, house } = await this.#open()
    const arrivals: Arrival[] = []
    let missing = Infinity
    // The newest ones come first, so one can start with them.
    for (const one of fresh.toSorted((a, b) => b.came - a.came)) {
      const raw = await cloud.mail(house, one.id)
      if (this.#stopped) return
      if (raw) arrivals.push(...this.#take(one, raw))
      else if (Date.now() - one.came < LATE) missing = Math.min(missing, one.rev)
      await new Promise((done) => setTimeout(done, this.#gap))
    }
    this.#store.setNote(key, String(Math.min(all.at(-1)!.rev, missing - 1)))
    if (first) return this.#store.promoteKnown(this.id)
    const unseen = arrivals.filter((one) => !one.seen)
    if (unseen.length) this.#hooks.arrived(this.id, this.#hooks.caught(this.id, unseen))
  }

  #folder(path: string) {
    const role = FOLDERS.find((one) => one.path === path)?.role
    return role && this.#store.role(this.id, role)
  }

  /** Brings a mail up to date that is here already, or has nothing to bring. */
  #known(one: Kept) {
    const spot = this.#store.remote(this.id, one.id)
    const there = this.#store.byUid(this.id, spot.id)
    if (one.folder === GONE) {
      if (there) this.#store.pushedDelete([there.id])
      this.#store.dropRemote(spot.id)
      return true
    }
    const folder = this.#folder(one.folder)
    if (!there || !folder) return !folder
    if (there.srv_folder_id !== folder.id) this.#store.serverMoved(there.id, folder.id)
    this.#store.setServerFlags(folder.id, spot.id, one.seen, one.starred)
    return true
  }

  #take(one: Kept, raw: Buffer): Arrival[] {
    const folder = this.#folder(one.folder)
    if (!folder) return []
    const uid = this.#store.remote(this.id, one.id).id
    const flags = [
      one.seen && '\\Seen',
      one.starred && '\\Flagged',
      one.answered && '\\Answered',
    ].filter((flag) => !!flag) as string[]
    const { message, part } = readMime(raw, uid, one.came, flags)
    const me = this.#row()
    const input = incoming(this.#store, message, folder, me, gateOf(PLACE.host) ?? null)
    const { html, text } = wordsOf(input.structure, part)
    const saved = this.#store.transaction(() => {
      const done = this.#store.insert(this.id, folder.id, input)
      this.#store.setBody(done.id, html, text)
      return done
    })
    this.#hooks.loaded([saved.id])
    this.#hooks.changed(this.id)
    if (!saved.fresh || folder.role !== 'inbox') return []
    return [
      {
        id: saved.id,
        threadId: saved.threadId,
        from: input.from.name || input.from.address,
        subject: input.subject,
        category: input.category,
        seen: input.seen || input.mine,
      },
    ]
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
    const { cloud, house } = await this.#open()
    const where = (row: Dirty) =>
      row.folder_id === null
        ? GONE
        : (FOLDERS.find((one) => one.role === this.#store.folder(row.folder_id!)?.role)?.path ?? '')
    // Most of the time many mails change the same way, and then it is one question.
    const groups = Map.groupBy(rows, (row) =>
      [where(row), row.seen, row.starred, row.answered].join(),
    )
    for (const list of groups.values())
      for (let at = 0; at < list.length; at += SOME) {
        const some = list.slice(at, at + SOME)
        const [row] = some as [Dirty]
        const folder = where(row)
        const ids = some.flatMap((one) => this.#store.remoteById(one.srv_uid)?.key ?? [])
        if (!folder || !ids.length) continue
        if (folder === GONE) await cloud.loseMail(house, ids)
        await cloud.sql(
          house,
          `UPDATE mail SET folder = ?, seen = ?, starred = ?, answered = ?, rev = ${NEXT}
           WHERE id IN (${ids.map(() => '?').join()})`,
          [folder, row.seen, row.starred, row.answered, ...ids],
        )
        this.#store.transaction(() => {
          if (folder === GONE) {
            this.#store.pushedDelete(some.map((one) => one.id))
            return
          }
          for (const one of some) {
            for (const flag of ['seen', 'starred', 'answered'] as const)
              this.#store.pushedFlags([one.id], flag, one[flag])
            if (one.folder_id !== one.srv_folder_id)
              this.#store.pushedMove(one.id, one.folder_id!, one.srv_uid)
          }
        })
      }
  }

  async append(role: Role, raw: Buffer, flags: string[]) {
    const folder = FOLDERS.find((one) => one.role === role)
    if (!folder) return
    const { cloud, house } = await this.#open()
    const id = randomUUID()
    await cloud.keepMail(house, id, raw)
    await cloud.sql(
      house,
      `INSERT INTO mail (id, box, came, size, folder, seen, rev) VALUES (?, ?, ?, ?, ?, ?, ${NEXT})`,
      [id, this.#row().email, Date.now(), raw.length, folder.path, +flags.includes('\\Seen')],
    )
  }

  async #raw(uid: number) {
    if (this.#last?.uid === uid) return this.#last.raw
    const mail = this.#store.remoteById(uid)
    const { cloud, house } = await this.#open()
    const raw = mail && (await cloud.mail(house, mail.key))
    if (!raw) throw new Error('This mail isn’t at Cloudflare anymore.')
    this.#last = { uid, raw }
    return raw
  }

  async download(_folderId: number, uid: number, part: string) {
    const data = readMime(await this.#raw(uid), uid, 0).file(part)
    if (!data) throw new Error('This file is gone.')
    return data
  }

  async headersOf(_folderId: number, uid: number) {
    return readHeaders(readMime(await this.#raw(uid), uid, 0).message.headers)
  }

  async syncFolder(_folderId: number) {
    await this.#again()
  }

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
    throw new Error('This mailbox has no folders of its own. A category works there.')
  }

  async renameFolder(_folderId: number, _name: string): Promise<{ from: string; to: string }[]> {
    throw new Error('This mailbox has no folders of its own.')
  }

  async removeFolder(_folderId: number) {
    throw new Error('This mailbox has no folders of its own.')
  }
}
