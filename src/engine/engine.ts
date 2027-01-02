import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { chmod, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { extname, join, basename } from 'node:path'
import { promisify } from 'node:util'
import { honest, lookOf, opens } from '../shared/files.ts'
import { cleanFolder, folderKey, isColor, isIcon } from '../shared/folders.ts'
import type {
  Address,
  Alias,
  Account,
  Cloud,
  EngineApi,
  EngineEvent,
  EngineMethod,
  LeaveResult,
  Leaving,
  ListTarget,
  NewAccount,
  Settings,
  SyncState,
  Undo,
  View,
} from '../shared/types.ts'
import { ADDRESS, blankDraft } from '../shared/draft.ts'
import { textToHtml } from '../shared/escape.ts'
import { answerFile, readInvite, type Answer } from '../shared/invite.ts'
import { doesSomething, fitsRule, hasCondition } from '../shared/rules.ts'
import { hasLeft } from '../shared/leave.ts'
import { hears, tells } from '../shared/notify.ts'
import { parcelOf } from '../shared/sense.ts'
import { SHOP, type Shop } from '../shared/shop.ts'
import { OwnSync, PLACE, seenKey } from './own.ts'
import { Resend, ResendSync } from './resend.ts'
import { createLicense } from './license.ts'
import {
  AccountSync,
  explain,
  imapClient,
  type AccountHooks,
  type Arrival,
  type Pace,
} from './account.ts'
import type { AiPlace, createAi } from './ai.ts'
import { ownAddresses, Store, type AccountRow } from './db.ts'
import { createGuard } from './guard.ts'
import { findLogo } from './logos.ts'
import type { createMate } from './mate.ts'
import type { Servers } from './servers.ts'
import { ENDPOINTS, GRAPH_SEND, refresh, signIn, type OAuthSecret } from './oauth.ts'
import { waitForPhone, type PhoneSync } from './phone.ts'
import { discover, lookAt } from './providers.ts'
import { createAddresses, type CloudPlace } from './addresses.ts'
import {
  awayMessage,
  buildMessage,
  htmlOf,
  inviteAnswer,
  plainMessage,
  senderOf,
  smtpTransport,
  type SmtpAuth,
} from './send.ts'
import { isOneClick, isPlainLeave, postOneClick, readMailto, waysOut } from './leave.ts'

const run = promisify(execFile)

type Brain = {
  ai: ReturnType<typeof createAi>
  mate: ReturnType<typeof createMate>
  servers: Servers
}

type Secret = { kind: 'password'; password: string } | OAuthSecret
type Sync = AccountSync | ResendSync | OwnSync

export type EngineDeps = {
  dir: string
  encrypt(text: string): Promise<string>
  decrypt(text: string): Promise<string>
  openExternal(url: string): void
  openPath(path: string): Promise<void>
  emit(event: EngineEvent): void
  findLogo?(site: string): Promise<string>
  leave?(link: string): Promise<boolean>
  ai?: Partial<AiPlace> & { wait?: number }
  shop?: Shop
  resend?: string
  ollama?: { base?: string; rest?: number }
  /** How long the mail servers wait at the start, so your mail is on the screen first. */
  calm?: number
  /** Where a phone finds this computer, for tests. */
  hosts?: string[]
  /** How much mail it gets at once. Without it, as much as is good for a computer. */
  pace?: Pace
  clouds?: Partial<Record<Cloud, string>>
  cloudflare?: CloudPlace
}

type Failure = {
  name?: string
  code?: string | number
  originalCode?: string
  responseCode?: number
  status?: number
  cause?: { code?: string }
  /** Who refused it, if it wasn’t the server of the account. */
  host?: string
  /** The mail was on its way already, so it may have arrived. */
  begun?: boolean
}

const OFFLINE =
  /^(EDNS|ENOTFOUND|EAI_AGAIN|ECONN\w+|ENETUNREACH|ENETDOWN|EHOSTUNREACH|EHOSTDOWN|ETIMEDOUT|ESOCKET|EPIPE|UND_ERR_\w+)$/

/** True when nothing went out and a later try could work. */
function comesBack(error: unknown) {
  const it = error as Failure
  if (it.begun) return false
  if (it.responseCode) return it.responseCode < 500
  const codes = [it.code, it.originalCode, it.cause?.code].map((one) => String(one ?? ''))
  if (codes.some((one) => /CERT|SELF_SIGNED|ALTNAME/i.test(one))) return false
  return it.status === 0 || it.name === 'TimeoutError' || codes.some((one) => OFFLINE.test(one))
}

const SAID: Partial<Record<Answer, [subject: string, text: string]>> = {
  yes: ['Accepted', 'will be there.'],
  maybe: ['Tentative', 'might be there.'],
  no: ['Declined', 'can’t make it.'],
}
const MOST_TEXT = 400_000
/** Files say nothing about their encoding. What isn’t UTF-8 is almost always from Windows. */
function readable(data: Uint8Array) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data, { stream: true })
  } catch {
    return new TextDecoder('windows-1252').decode(data)
  }
}

/** The same mail with another ID, for the copy in Sent. */
function named(raw: Buffer, id: string) {
  const text = raw.toString('latin1')
  const end = text.search(/\r?\n\r?\n/)
  const head = text
    .slice(0, end)
    .replace(/^Message-ID:[^\r\n]*(?:\r?\n[ \t][^\r\n]*)*/im, `Message-ID: ${id}`)
  return Buffer.from(head + text.slice(end), 'latin1')
}

const MAX_INLINE = 8_000_000
const NEWS = 'https://keni.app/changelog'

let told: { at: number; text: string } | undefined
/** Asks for nothing but the page, and at most once an hour. */
async function changelog() {
  if (told && Date.now() - told.at < 3_600_000) return told.text
  const answer = await fetch(NEWS, {
    signal: AbortSignal.timeout(15_000),
    credentials: 'omit',
  }).catch(() => null)
  if (!answer?.ok) throw new Error('The changelog can’t be reached right now.')
  const text = (await answer.text()).slice(0, 2_000_000)
  told = { at: Date.now(), text }
  return text
}
/** Longer than the longest wait between two tries to send. */
const NAP = 2 * 3_600_000
const DAY = 86_400_000
const SEALED = 'sealed:'
/** Keys and sign-ins of MCP servers. */
const MCP = 'mcp-'
const DOOR = new Set(['ai', 'aiMay', 'aiHidden'])
const MIND = new Set(['ai', 'aiFrom', 'aiModel', 'aiCloud', 'aiAhead', 'aiAheadCloud', 'aiHidden'])
/** The settings that mean the same on a phone. Nothing about the AI or the license is in here. */
const CARRIED = [
  'theme',
  'images',
  'notify',
  'notifyFor',
  'spam',
  'logos',
  'sort',
  'preview',
  'headings',
  'senders',
  'undoSeconds',
  'followDays',
  'parcels',
  'sound',
  'soundFor',
  'googleClientId',
  'microsoftClientId',
] as const satisfies (keyof Settings)[]

const ALWAYS = new Set<EngineMethod>([
  'license',
  'activateLicense',
  'startTrial',
  'removeLicense',
  'buyComputers',
  'settings',
  'setSettings',
  'accounts',
  'editing',
  'asks',
  'signIns',
])

export async function createEngine(deps: EngineDeps) {
  await mkdir(deps.dir, { recursive: true, mode: 0o700 })
  await chmod(deps.dir, 0o700).catch(() => {})
  const store = new Store(join(deps.dir, 'mail.db'))
  store.recoverDrafts()
  const guard = createGuard(store)
  const lookingFor = new Map<string, Promise<string>>()
  let looking = 0
  const lookups: (() => void)[] = []
  const syncs = new Map<number, Sync>()
  const reviewed = new Set<number>()
  const states = new Map<number, { state: SyncState; error: string }>()
  const secrets = new Map<number, Secret>()
  const pending = new Map<number, NodeJS.Timeout>()
  let timer: NodeJS.Timeout | undefined
  /** Mail that couldn’t go out yet, with how often and since when it was tried. */
  const tries = new Map<string, { count: number; since: number; last: number }>()
  const running = new Set<Promise<void>>()
  const fresh = new Set<number>()
  const undos = new Map<number, () => void>()
  let undoing = 0
  let relabeling = 0
  let closed = false

  const calm = new Promise<void>((go) => setTimeout(go, deps.calm ?? 0))

  const each = (accountId: number) => (accountId ? [accountId] : [...syncs.keys()])

  const need = (id: number) => {
    const found = syncs.get(id)
    if (!found) throw new Error('This account is gone.')
    return found
  }

  function badge() {
    let count = 0
    for (const account of store.accounts()) count += store.unread(account.id, 'important')
    deps.emit({ type: 'badge', count })
  }

  function changed(accountId: number) {
    if (closed || pending.has(accountId)) return
    pending.set(
      accountId,
      setTimeout(() => {
        pending.delete(accountId)
        if (closed) return
        deps.emit({ type: 'changed', accountId })
        badge()
      }, 60),
    )
  }

  async function secretOf(id: number) {
    const known = secrets.get(id)
    if (known) return known
    const row = store.account(id)
    if (!row) throw new Error('This account is gone.')
    const text = await deps.decrypt(row.secret).catch(() => {
      // The keychain keeps the key under the name of the app, so a Mac loses it with a new name.
      const message = 'The saved password can’t be read anymore. Please sign in again.'
      throw Object.assign(new Error(message), { expired: true })
    })
    const secret = JSON.parse(text) as Secret
    secrets.set(id, secret)
    return secret
  }

  async function keep(id: number, secret: Secret) {
    secrets.set(id, secret)
    store.updateAccount(id, { secret: await deps.encrypt(JSON.stringify(secret)) })
  }

  async function authFor(id: number, fresh: boolean): Promise<SmtpAuth> {
    const user = store.account(id)?.username ?? ''
    let secret = await secretOf(id)
    if (secret.kind === 'password') return { user, pass: secret.password }
    if (fresh || secret.expires < Date.now() + 60_000) {
      secret = await refresh(secret)
      await keep(id, secret)
    }
    return { user, accessToken: secret.accessToken }
  }

  function arrived(accountId: number, list: Arrival[]) {
    for (const { id } of list) void answerAway(id)
    const settings = store.settings()
    const { banners } = settings
    const own = banners === 'own'
    for (const one of list) store.wake(one.threadId)
    for (const { id } of list)
      if (store.isLoaded(id)) track(id)
      else fresh.add(id)
    const told = list.filter((one) => !one.seen && !one.quiet && tells(settings, one.category))
    if (!told.length) return
    // Several at once make one sound, and only if there is one among them that somebody wants to hear.
    const account = store.account(accountId)
    const mine = account ? ownAddresses(account) : []
    const loud = told.find((one) => hears(settings, store.facts(one.id)?.from.address ?? '', mine))
    if (told.length > 3)
      return deps.emit({
        type: 'notify',
        accountId,
        threadId: '',
        title: `${told.length} new mails`,
        body: [...new Set(told.map((one) => one.from))].slice(0, 4).join(', '),
        snippet: '',
        logo: '',
        quiet: !loud,
        own,
      })
    for (const one of told) {
      const row = store.peek(one.threadId)
      deps.emit({
        type: 'notify',
        accountId,
        threadId: one.threadId,
        title: one.from,
        body: one.subject || 'No subject',
        snippet: row.snippet,
        logo: row.logo,
        quiet: one !== loud,
        own,
      })
    }
  }

  /** Tells someone once that you’re away. */
  async function answerAway(id: number) {
    const mail = store.awayMail(id)
    // Resend can’t mark an answer as automatic, and then two machines could go on forever.
    if (!mail || mail.account.provider === 'resend') return
    const { account, me, from } = mail
    store.toldAway(account.id, from.address, true)
    try {
      const { raw, envelope } = await awayMessage(account, me, from, mail)
      await hand(account, envelope, raw)
    } catch {
      // The next mail from them tries again.
      if (!closed) store.toldAway(account.id, from.address, false)
    }
  }

  /** Hides delivery mail until the parcel comes, and clears the old ones when it is there. */
  function track(id: number) {
    fresh.delete(id)
    const mail = store.shipped(id)
    const parcel = mail && parcelOf(mail.subject, mail.text, mail.date)
    if (!parcel) return
    const older = store.parcel(id, parcel)
    if (!store.settings().parcels || Date.now() - mail.date > 3 * DAY) return
    if (parcel.state === 'there') {
      if (!older.length || !store.role(mail.accountId, 'archive')) return
      const { undo } = store.act(older, 'archive')
      poke([mail.accountId])
      return didIt(
        `Delivered. ${older.length === 1 ? 'The older mail about it is' : `${older.length} older mails about it are`} archived`,
        () => api.undo(undo),
      )
    }
    // Order numbers can be short, and then they fit too many mails.
    if (!mail.calm || (parcel.key.match(/\d/g) ?? []).length < 7) return
    const until = new Date(parcel.day).setHours(8, 0, 0, 0)
    if (!parcel.day || new Date(until).toDateString() === new Date().toDateString()) return
    if (until < Date.now()) return
    const threads = [mail.threadId, ...older]
    const before = threads.map((one) => store.snoozedUntil(one))
    threads.forEach((one) => store.snooze(one, until))
    changed(mail.accountId)
    schedule()
    const day = new Date(until).toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    didIt(`Hidden until ${day}: ${mail.subject || 'a delivery'}`, () => {
      threads.forEach((one, index) => store.snooze(one, before[index] ?? 0))
      changed(mail.accountId)
      schedule()
    })
  }

  function didIt(text: string, undo: () => void) {
    const key = -++undoing
    undos.set(key, undo)
    deps.emit({ type: 'did', text, undo: key, draftId: '', wait: 0 })
  }

  /** Reads every mail again after the labels changed. */
  async function relabel() {
    const mine = ++relabeling
    let last = store.senseMore(0, 60, true)
    while (last) {
      await new Promise((resolve) => setTimeout(resolve, 4))
      if (closed || mine !== relabeling) return
      last = store.senseMore(last, 60, true)
    }
    for (const account of store.accounts()) changed(account.id)
  }

  const caught = (accountId: number, list: Arrival[]) =>
    ruled(accountId, unwanted(accountId, allowed(accountId, list)))

  /** Mail from blocked senders goes to Spam, and nobody hears about it. */
  function allowed(accountId: number, list: Arrival[]) {
    const bad = list.filter((one) =>
      store.isBlocked(accountId, store.facts(one.id)?.from.address ?? ''),
    )
    if (!bad.length) return list
    store.place(
      bad.map((one) => one.id),
      store.role(accountId, 'junk') ? 'junk' : 'trash',
    )
    poke([accountId])
    return list.filter((one) => !bad.includes(one))
  }

  /** Muted conversations and the user’s own rules. */
  function ruled(accountId: number, list: Arrival[]) {
    const rules = store.rules()
    let did = false
    const out = list.map((one): Arrival => {
      if (store.isMuted(one.threadId)) {
        store.place([one.id], 'archive')
        did = true
        return { ...one, quiet: true }
      }
      const mail = store.facts(one.id)
      const fits = mail && !mail.mine ? rules.filter((rule) => fitsRule(rule, mail)) : []
      const change = fits.length ? store.obey(one.id, fits) : null
      if (!change) return one
      did = true
      const { before, after } = change
      return {
        ...one,
        category: after.category,
        seen: !!after.seen,
        quiet: after.folder_id !== before.folder_id || fits.some((rule) => rule.quiet),
      }
    })
    if (did) poke([accountId])
    return out
  }

  function unwanted(accountId: number, list: Arrival[]) {
    if (store.settings().spam !== 'move') return list
    const bad = list.filter((one) => !one.seen && store.verdict(one.id) === 'spam')
    if (!bad.length || !store.role(accountId, 'junk')) return list
    const back = bad.filter((one) => store.twinInJunk(one.id))
    const drop = (some: Arrival[]) => {
      if (!some.length) return
      store.place(
        some.map((one) => one.id),
        'junk',
      )
      syncs.get(accountId)?.pushSoon()
      changed(accountId)
    }
    drop(bad.filter((one) => !back.includes(one)))
    if (back.length) void returned(accountId, back).then(drop)
    return list.filter((one) => !bad.includes(one))
  }

  /** Someone may have taken these out of Spam in another app. Then the copy there is gone. */
  async function returned(accountId: number, list: Arrival[]) {
    const twins = new Map(list.map((one) => [one, store.twinInJunk(one.id)]))
    const junk = store.role(accountId, 'junk')
    const sync = syncs.get(accountId)
    if (junk && sync instanceof AccountSync) await sync.syncFolder(junk.id).catch(() => {})
    if (closed) return []
    const good = list.filter((one) => !store.spotOf(twins.get(one) ?? 0))
    guard.decide(
      good.map((one) => one.id),
      'good',
    )
    changed(accountId)
    return list.filter((one) => !good.includes(one))
  }

  async function logoFor(site: string) {
    const kept = store.logo(site)
    if (kept && kept.until > Date.now()) return kept.data
    if (looking >= 4) await new Promise<void>((resolve) => lookups.push(resolve))
    looking++
    try {
      const data = await (deps.findLogo ?? findLogo)(site)
      if (!closed) store.keepLogo(site, data, Date.now() + (data ? 60 : 10) * DAY)
      return data
    } catch {
      return kept?.data ?? ''
    } finally {
      looking--
      lookups.shift()?.()
    }
  }

  async function tidy() {
    if (store.version() >= 5) return
    const pause = () => new Promise<boolean>((resolve) => setTimeout(() => resolve(!closed), 4))
    if (store.version() < 2) {
      let rows = store.staleSnippets(0, 40)
      while (rows.length) {
        store.renewSnippets(rows)
        if (!(await pause())) return
        rows = store.staleSnippets(rows.at(-1)?.id ?? 0, 40)
      }
      store.version(2)
    }
    if (store.version() < 3) {
      let last = store.resort(0, 100)
      while (last) {
        if (!(await pause())) return
        last = store.resort(last, 100)
      }
      store.version(3)
    }
    let last = store.senseMore(0, 60, false)
    while (last) {
      if (!(await pause())) return
      last = store.senseMore(last, 60, false)
    }
    store.forgetFailed()
    store.version(5)
    for (const account of store.accounts()) changed(account.id)
  }

  async function review(accountId: number) {
    if (reviewed.has(accountId) || store.settings().spam === 'off') return
    reviewed.add(accountId)
    const ids = store.recentIncoming(accountId, 400)
    for (let at = 0; at < ids.length; at += 20) {
      await new Promise((resolve) => setTimeout(resolve, 5))
      if (closed || !syncs.has(accountId)) return
      guard.look(ids.slice(at, at + 20))
    }
    if (ids.length) changed(accountId)
  }

  function begin(id: number) {
    const hooks: AccountHooks = {
      auth: async (accountId, again) => {
        await calm
        return authFor(accountId, again)
      },
      changed,
      arrived,
      caught,
      loaded(ids) {
        if (store.settings().spam !== 'off') guard.look(ids)
        store.transaction(() => ids.forEach((one) => store.sense(one)))
        for (const one of ids) if (fresh.has(one)) track(one)
        brain?.mate.wake()
      },
      state(accountId, state, error) {
        const before = states.get(accountId)
        if (before?.state === state && before.error === error) return
        states.set(accountId, { state, error })
        deps.emit({ type: 'accounts' })
        if (state !== 'ready') return
        void review(accountId)
        void file(accountId)
        hurry(accountId)
      },
      refused(_accountId, count, folder) {
        const what = count === 1 ? 'That mail' : `${count} mails`
        deps.emit({
          type: 'did',
          text: folder
            ? `${what} couldn’t move to ${folder}. The mailbox may be full.`
            : `${what} couldn’t be deleted on the server.`,
          undo: 0,
          draftId: '',
          wait: 0,
        })
      },
    }
    const { provider, email } = store.account(id) ?? {}
    const sync =
      provider === 'resend'
        ? new ResendSync(id, store, hooks, deps.resend)
        : provider === 'cloudflare'
          ? new OwnSync(id, store, hooks, () => addresses.home(email!), deps.cloudflare?.gap)
          : new AccountSync(id, store, hooks, deps.pace)
    syncs.set(id, sync)
    states.set(id, { state: 'connecting', error: '' })
    sync.start()
  }

  async function verify(input: NewAccount) {
    if (input.provider === 'resend')
      return (await new Resend(input.password.trim(), deps.resend).inbox(input.email.trim())).name
    const auth = { user: input.username, pass: input.password }
    const client = await imapClient(input.imap, auth)
    try {
      await client.connect()
      await client.logout()
    } catch (error) {
      client.close()
      throw new Error(explain(error, input.imap.host), { cause: error })
    }
    const transport = await smtpTransport(input.smtp, auth)
    try {
      await transport.verify()
    } catch (error) {
      throw new Error(`Mail can come in, but not go out. ${explain(error, input.smtp.host)}`, {
        cause: error,
      })
    } finally {
      transport.close()
    }
    return input.name.trim()
  }

  function refuseTwice(email: string) {
    if (store.accounts().some((one) => one.email.toLowerCase() === email.toLowerCase()))
      throw new Error('That account is already in Keni Mail.')
  }

  function aliasesFor(id: number, list: Address[]) {
    const main = store.account(id)?.email.toLowerCase()
    const had = store.account(id)?.aliases ?? []
    const out = new Map<string, Alias>()
    for (const one of list) {
      const address = one.address.trim().toLowerCase()
      if (!ADDRESS.test(address)) throw new Error(`${one.address} isn’t an email address.`)
      if (address === main) throw new Error('That’s the main address of this account.')
      const before = had.find((it) => it.address === address)
      out.set(address, { ...before, name: one.name.trim(), address })
    }
    return [...out.values()]
  }

  const addresses = createAddresses({
    store,
    encrypt: deps.encrypt,
    decrypt: deps.decrypt,
    emit: deps.emit,
    openExternal: deps.openExternal,
    place: deps.cloudflare,
  })

  /** `own` is the mail with Bcc in it. */
  async function hand(
    account: AccountRow,
    envelope: { from: string; to: string[] },
    raw: Buffer,
    own = raw,
  ) {
    let begun = false
    const cloud = await addresses.deliver(account, envelope, raw)
    if (cloud) return { saved: false, ...cloud }
    const transport = await smtpTransport(
      account.smtp,
      await authFor(account.id, false),
      (line) => {
        if (/^(DATA|BDAT)\b/i.test(line)) begun = true
      },
    )
    try {
      const { rejected } = await transport.sendMail({ envelope, raw })
      const saved = account.provider === 'gmail' || account.provider === 'outlook'
      return { saved, rejected: rejected.map(String), id: '' }
    } catch (error) {
      const secret = await secretOf(account.id)
      const blocked = (error as Failure).code === 'EAUTH'
      if (!blocked || secret.kind !== 'oauth' || secret.provider !== 'outlook')
        throw Object.assign(error as Error, { begun })
      await sendWithGraph(secret, own)
      return { saved: true, rejected: [] as string[], id: '' }
    } finally {
      transport.close()
    }
  }

  /** Puts mail into Sent that didn’t get there when it went out. */
  const filing = new Map<number, Promise<void>>()
  /** One after the other, or the same mail lands in Sent twice. */
  function file(accountId: number) {
    const job = (filing.get(accountId) ?? Promise.resolve()).then(() => fileAll(accountId))
    filing.set(accountId, job)
    return job
  }

  async function fileAll(accountId: number) {
    const sync = syncs.get(accountId)
    if (!sync || sync instanceof ResendSync) return
    for (const one of store.unfiled(accountId)) {
      try {
        await sync.append('sent', Buffer.from(one.raw), ['\\Seen'])
      } catch {
        return
      }
      store.filed(one.id)
    }
  }

  /** The account works again, so mail that waited for the internet can go. */
  function hurry(accountId: number) {
    let some = false
    for (const [id, tried] of tries) {
      const draft = store.draft(id)
      if (draft?.accountId !== accountId || draft.state !== 'scheduled') continue
      if (Date.now() - tried.last < 20_000) continue
      store.setDraftState(id, 'scheduled', Date.now())
      some = true
    }
    if (some) schedule()
  }

  function deliver(draftId: string) {
    const job = attempt(draftId).finally(() => running.delete(job))
    running.add(job)
    return job
  }

  async function attempt(draftId: string) {
    const draft = store.draft(draftId)
    const account = draft && store.account(draft.accountId)
    if (!draft || !account) return
    store.setDraftState(draftId, 'sending', draft.sendAt)
    try {
      const files = await Promise.all(
        draft.files.map(async (file) => {
          const forwarded = Number(/^attachment:(\d+)$/.exec(file.path)?.[1] ?? 0)
          const id =
            forwarded && !store.attachment(forwarded)
              ? store.sameFile(draft.threadId, file.name, file.size) || forwarded
              : forwarded
          const path = id ? (await fileOf(id)).path : file.path
          if (!existsSync(path))
            throw new Error(`${file.name} isn’t where it was. Attach it again.`)
          return { ...file, path }
        }),
      )
      const sync = syncs.get(account.id)
      if (sync instanceof ResendSync) {
        const loaded = files.map(async (file) => ({
          name: file.name,
          data: await readFile(file.path),
        }))
        await sync.send(draft, htmlOf(draft), await Promise.all(loaded))
        store.deleteDraft(draftId)
        deps.emit({ type: 'sent', draftId, ok: true, error: '' })
        if (draft.inReplyTo) store.answered(account.id, draft.inReplyTo)
        return changed(account.id)
      }
      const { raw, own, envelope } = await buildMessage({ ...draft, files }, account)
      const { saved, rejected, id } = await hand(account, envelope, raw, own)
      tries.delete(draftId)
      if (!saved && store.account(account.id)) store.keepSent(account.id, id ? named(own, id) : own)
      store.deleteDraft(draftId)
      if (draft.serverId) store.trashMessage(draft.serverId)
      // Gmail throws away the copy that comes back to the account it was sent from.
      const back =
        account.provider === 'gmail' &&
        account.aliases.find((one) => one.by && envelope.to.includes(one.address))
      const note = rejected.length
        ? `Sent, but not to ${rejected.join(', ')}. The server refused ${rejected.length === 1 ? 'that address' : 'those addresses'}.`
        : back
          ? `Sent. Gmail hides mail you send to yourself, so you’ll only find it in Sent. To try ${back.address}, write to it from another account.`
          : ''
      deps.emit({ type: 'sent', draftId, ok: true, error: '', ...(note ? { note } : {}) })
      if (draft.inReplyTo) store.answered(account.id, draft.inReplyTo)
      if (sync) {
        await file(account.id)
        const sent = store.role(account.id, 'sent')
        if (sent) await sync.syncFolder(sent.id).catch(() => {})
        sync.pushSoon()
      }
    } catch (error) {
      const it = error as Failure
      const now = Date.now()
      // A long gap means the computer was asleep, and that doesn’t count.
      const tried = tries.get(draftId)
      const { count, since } = tried && now - tried.last < NAP ? tried : { count: 0, since: now }
      if (comesBack(error) && now - since < DAY) {
        const later = now + Math.min(30 * 60_000, 30_000 * 2 ** count)
        tries.set(draftId, { count: count + 1, since, last: now })
        store.setDraftState(draftId, 'scheduled', later)
        const text = it.responseCode
          ? `${it.host ?? account.smtp.host} doesn’t take mail right now.`
          : 'No connection, so it’s not sent yet.'
        if (!count) deps.emit({ type: 'sent', draftId, ok: false, error: text, later })
        return changed(account.id)
      }
      tries.delete(draftId)
      const text =
        it.begun && !it.responseCode
          ? 'The connection broke while it was being sent, so it may have arrived. Check with them before you send it again.'
          : explain(error, it.host ?? account.smtp.host)
      store.setDraftState(draftId, 'failed', 0, text)
      deps.emit({ type: 'sent', draftId, ok: false, error: text })
      deps.emit({
        type: 'notify',
        accountId: account.id,
        threadId: '',
        title: 'A mail wasn’t sent',
        body: draft.subject || 'No subject',
        snippet: 'It’s in Drafts.',
        logo: '',
        quiet: !store.settings().sound,
        own: store.settings().banners === 'own',
      })
    }
    changed(account.id)
  }

  async function sendWithGraph(secret: OAuthSecret, raw: Buffer) {
    const token = await refresh(secret, GRAPH_SEND)
    const answer = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
      method: 'POST',
      headers: { authorization: `Bearer ${token.accessToken}`, 'content-type': 'text/plain' },
      body: raw.toString('base64'),
      signal: AbortSignal.timeout(60_000),
    }).catch((error: unknown) => {
      throw Object.assign(error as Error, { begun: true })
    })
    if (!answer.ok) throw new Error(`Microsoft didn’t take the message (${answer.status}).`)
  }

  async function tick() {
    clearTimeout(timer)
    if (closed || !open()) return
    // Kept on disk, so what came due while Keni Mail was closed still shows up.
    const since = Number(store.note('woke')) || Date.now()
    const now = Date.now()
    store.setNote('woke', String(now))
    const awake = store.dueSnoozes(since)
    for (const one of awake) {
      store.act([one.thread_id], 'unread')
      syncs.get(one.account_id)?.pushSoon()
      if (awake.length > 3) {
        changed(one.account_id)
        continue
      }
      const row = store.thread(one.account_id, one.thread_id)
      const last = row?.messages.at(-1)
      if (row && last)
        deps.emit({
          type: 'notify',
          accountId: one.account_id,
          threadId: one.thread_id,
          title: last.from.name || last.from.address,
          body: row.subject,
          snippet: last.snippet,
          logo: last.logo,
          quiet: !store.settings().sound,
          own: store.settings().banners === 'own',
        })
      changed(one.account_id)
    }
    if (awake.length > 3)
      deps.emit({
        type: 'notify',
        accountId: awake[0]?.account_id ?? 0,
        threadId: '',
        title: `${awake.length} mails are back`,
        body: 'They were hidden until now.',
        snippet: '',
        logo: '',
        quiet: !store.settings().sound,
        own: store.settings().banners === 'own',
      })
    for (const one of store.dueFollows(since).slice(0, 3)) {
      const row = store.thread(one.accountId, one.threadId)
      const who = row?.messages.at(-1)?.to[0]
      if (row && who && store.settings().notify !== 'none')
        deps.emit({
          type: 'notify',
          accountId: one.accountId,
          threadId: one.threadId,
          title: `No answer from ${who.name || who.address} yet`,
          body: row.subject,
          snippet: 'A reminder is ready to send.',
          logo: '',
          quiet: !store.settings().sound,
          own: store.settings().banners === 'own',
        })
      changed(one.accountId)
    }
    await Promise.all(store.dueDrafts(Date.now()).map((draft) => deliver(draft.id)))
    // Sending can take a while. What came due in the meantime has its turn now.
    if (store.dueSnoozes(now).length || store.dueFollows(now).length) return tick()
    schedule()
  }

  function schedule() {
    clearTimeout(timer)
    if (closed) return
    const next = [store.nextDraft(), store.nextSnooze(), store.nextFollow()].filter((at) => at > 0)
    if (!next.length) return
    const wait = Math.max(0, Math.min(...next) - Date.now())
    timer = setTimeout(() => void tick(), Math.min(wait + 5, 60_000))
  }

  const fetching = new Map<number, ReturnType<typeof fetchFile>>()
  /** Whoever asks for a file that is on its way waits for the same one. */
  function fileOf(id: number) {
    const job = fetching.get(id) ?? fetchFile(id).finally(() => fetching.delete(id))
    fetching.set(id, job)
    return job
  }

  async function fetchFile(id: number) {
    const file = store.attachment(id)
    if (!file) throw new Error('That file is gone.')
    const mark = [id, file.header, file.date, file.part, file.size, file.name]
    const key = createHash('sha256').update(JSON.stringify(mark)).digest('hex').slice(0, 32)
    const dir = join(deps.dir, 'files', shelf(file.account_id), key)
    const path = join(dir, safeName(file.name))
    if (!existsSync(path)) {
      if (file.srv_uid === null) throw new Error('Still syncing. Try again in a moment.')
      const data = await need(file.account_id).download(file.srv_folder_id, file.srv_uid, file.part)
      await mkdir(dir, { recursive: true })
      await writeFile(path, data)
      try {
        await quarantine(path)
      } catch (error) {
        await rm(path, { force: true })
        throw error
      }
      await chmod(path, 0o444)
    }
    return { file, path }
  }

  const shelf = (accountId: number) => {
    const email = store.account(accountId)?.email ?? ''
    return `${accountId}-${createHash('sha256').update(email).digest('hex').slice(0, 12)}`
  }

  async function sweep() {
    const root = join(deps.dir, 'files')
    const mine = new Set(store.accounts().map((one) => shelf(one.id)))
    for (const name of await readdir(root).catch(() => [])) {
      const box = join(root, name)
      if (/^\d+-[0-9a-f]{12}$/.test(name) && !mine.has(name)) {
        await rm(box, { recursive: true, force: true })
        continue
      }
      const list = mine.has(name) ? await readdir(box).catch(() => []) : ['']
      for (const one of list) {
        const at = join(box, one)
        const age = Date.now() - ((await stat(at).catch(() => null))?.mtimeMs ?? Date.now())
        if (age > KEEP) await rm(at, { recursive: true, force: true })
      }
    }
  }

  const poke = (accounts: Iterable<number>) => {
    for (const id of accounts) {
      syncs.get(id)?.pushSoon()
      changed(id)
    }
  }

  async function plainly<T>(accountId: number, work: (sync: Sync) => Promise<T>) {
    try {
      return await work(need(accountId))
    } catch (error) {
      const host = store.account(accountId)?.imap.host ?? 'the server'
      throw new Error(explain(error, host), { cause: error })
    }
  }

  function rekey(accountId: number, moved: Map<string, string | null>) {
    const names = new Map(
      [...moved].map(([from, to]) => [
        folderKey(accountId, from) as string,
        to === null ? null : folderKey(accountId, to),
      ]),
    )
    const next = (list: string[]) =>
      list.flatMap((key) => {
        const to = names.has(key) ? names.get(key) : key
        return to ? [to] : []
      })
    const { boxes, hidden } = store.settings()
    if (![...boxes, ...hidden].some((key) => names.has(key))) return
    store.setSettings({ boxes: next(boxes), hidden: next(hidden) })
    deps.emit({ type: 'settings' })
  }

  const folderFor = (accountId: number, view: View) => {
    if (view.kind === 'folder') return store.folder(view.id)
    if (view.kind === 'role') return store.role(accountId, view.role)
    if (view.kind === 'category' || view.kind === 'custom') return store.role(accountId, 'inbox')
    return undefined
  }

  let sealing = Promise.resolve()
  const seal = (text: string) => {
    sealing = sealing
      .then(async () => store.sealClientSecret(text && SEALED + (await deps.encrypt(text))))
      .catch(() => {})
  }
  const clientSecret = async () => {
    await sealing
    const kept = store.settings().googleClientSecret
    return kept.startsWith(SEALED) ? deps.decrypt(kept.slice(SEALED.length)) : kept
  }
  const shown = (settings: Settings): Settings => ({
    ...settings,
    googleClientSecret: settings.googleClientSecret && 'saved',
  })
  const loose = store.settings().googleClientSecret
  if (loose && !loose.startsWith(SEALED)) seal(loose)

  const license = createLicense({
    ...(deps.shop ?? SHOP),
    label: { darwin: 'Mac', win32: 'Windows', linux: 'Linux' }[process.platform as string] ?? 'PC',
    read: () => store.note('license'),
    write: (value) => store.setNote('license', value),
    trial: {
      read: () => store.note('trial'),
      write: (value) => store.setNote('trial', value),
    },
    encrypt: deps.encrypt,
    decrypt: deps.decrypt,
    changed: () => {
      deps.emit({ type: 'license' })
      unlock()
    },
  })
  const open = () => {
    const { needed, state } = license.info()
    return !needed || state === 'active' || state === 'trial'
  }
  const unlock = () => {
    if (closed) return
    if (open()) {
      for (const one of store.accounts()) if (!syncs.has(one.id)) begin(one.id)
    } else {
      for (const sync of syncs.values()) void sync.stop()
      syncs.clear()
    }
    applyAi()
    schedule()
  }
  // A trial can end while the app is open. The page also wants to know how much of it is left.
  let was = license.info().state
  let minutes = 0
  const watch = () => {
    license.look()
    const { state } = license.info()
    if (state !== was) {
      was = state
      deps.emit({ type: 'license' })
      unlock()
    } else if (state === 'trial' && ++minutes % 30 === 0) deps.emit({ type: 'license' })
  }
  const checks = [
    setInterval(watch, 60_000),
    setTimeout(() => void license.check(), 20_000),
    setInterval(() => void license.check(), DAY / 2),
  ]
  for (const one of checks) one.unref()

  /** Everything with AI in it is big, so it is only loaded once the AI is used. */
  let brains: Promise<Brain> | null = null
  let brain: Brain | null = null
  let starting: NodeJS.Timeout | undefined
  let writing = ''

  const leaving = new Set<string>()
  const listKey = (accountId: number, address: string) =>
    `${accountId} ${address.trim().toLowerCase()}`

  async function requestLeave(
    accountId: number,
    who: string,
    messageId: number,
    bulk: boolean,
  ): Promise<Leaving | null> {
    const account = store.account(accountId)
    const mail = store.listMail(accountId, who, messageId)
    if (!account || !mail || (bulk && (!mail.eligible || hasLeft(mail.left, mail.date))))
      return null
    if (mail.verdict === 'spam' || mail.verdict === 'danger')
      throw new Error('This looks like spam. Move it to Spam instead of answering it.')
    const ways = waysOut(mail.unsubscribe)
    const done = (how: 'done' | 'mail') => {
      if (!mail.notice) store.leave(accountId, who, Date.now())
      changed(accountId)
      return { how, url: '' }
    }
    const sync = syncs.get(accountId)
    let failed = false
    if (ways.web && mail.srv_uid && mail.srv_folder_id && sync && !(sync instanceof ResendSync)) {
      const headers = await sync.headersOf(mail.srv_folder_id, mail.srv_uid).catch(() => null)
      if (!headers) failed = true
      else if (isOneClick(headers)) {
        if (await (deps.leave ?? postOneClick)(ways.web).catch(() => false)) return done('done')
        failed = true
      }
    }
    const to = readMailto(ways.mail)
    // It would go out in your name, so you see it first unless it’s clearly just an unsubscribe.
    if (to && !isPlainLeave(to, who)) {
      if (ways.web) return { how: 'page', url: ways.web }
      return { how: 'write', url: ways.mail }
    }
    if (to && sync && !(sync instanceof ResendSync)) {
      const { raw, envelope } = await plainMessage(account, to.address, to.subject, to.body)
      const sent = await hand(account, envelope, raw).then(
        () => true,
        (error: unknown) => {
          if (bulk || !ways.web)
            throw new Error(explain(error, account.smtp.host), { cause: error })
          return false
        },
      )
      if (sent) return done('mail')
    }
    if (bulk && failed) throw new Error('Unsubscribe request failed.')
    if (ways.web) return { how: 'page', url: ways.web }
    throw new Error('This sender didn’t add a way to unsubscribe.')
  }

  async function inviteOf(fileId: number) {
    const { path } = await fileOf(fileId)
    return readInvite(await readFile(path, 'utf8'))
  }

  /** A conversation with everything in it, or as much as there is after 20 seconds. */
  async function whole(accountId: number, threadId: string) {
    const now = store.thread(accountId, threadId)
    if (!now?.messages.some((one) => !one.loaded)) return now
    const loading = syncs.get(accountId || now.accountId)?.loadThread(threadId)
    await Promise.race([
      Promise.resolve(loading).catch(() => {}),
      new Promise((done) => setTimeout(done, 20_000).unref()),
    ])
    return store.thread(accountId, threadId)
  }

  let phone: PhoneSync | null = null
  let allow: ((yes: boolean) => void) | null = null
  const tellPhone = (state: 'asks' | 'left' | 'synced' | 'over', device = '') =>
    deps.emit({ type: 'phone', state, device })

  function closePhone() {
    allow?.(false)
    phone?.close()
    phone = null
  }

  /** What a phone needs to get the mail by itself. */
  async function forPhone() {
    // Their mail is in the Cloudflare account of the user, and a phone can’t look in there yet.
    const rows = store.accounts().filter((one) => one.provider !== 'cloudflare')
    const accounts = await Promise.all(
      rows.map(async (row) => ({
        email: row.email,
        name: row.name,
        provider: row.provider,
        auth: row.auth,
        username: row.username,
        signature: row.signature,
        aliases: row.aliases.map((one) => (one.by ? { ...one, by: 'nobody' as const } : one)),
        imap: row.imap,
        smtp: row.smtp,
        secret: await secretOf(row.id),
      })),
    )
    const all = store.settings()
    const settings = {
      ...Object.fromEntries(CARRIED.map((name) => [name, all[name]])),
      googleClientSecret: await clientSecret(),
    }
    return { v: 1, accounts, settings }
  }

  const api: EngineApi = {
    async phoneCode() {
      closePhone()
      if (!store.accounts().length) throw new Error('Add an account first.')
      const mine: PhoneSync = await waitForPhone({
        ...(deps.hosts ? { hosts: deps.hosts } : {}),
        async give(device, gone) {
          const yes = await new Promise<boolean | null>((answer) => {
            allow = answer
            gone.addEventListener('abort', () => answer(null))
            tellPhone('asks', device)
          })
          allow = null
          if (yes) return forPhone()
          if (yes === null) tellPhone('left', device)
          if (yes === null) throw new Error('The phone is gone.')
          return null
        },
        done(device) {
          if (phone === mine) phone = null
          tellPhone(device === null ? 'over' : 'synced', device ?? '')
        },
      })
      if (closed) mine.close()
      phone = mine
      return { link: mine.link, until: mine.until }
    },
    answerPhone: (yes) => allow?.(yes),
    closePhone,
    license: () => {
      void license.count().catch(() => {})
      return license.info()
    },
    activateLicense: (key) => license.activate(key),
    startTrial: () => license.try(),
    removeLicense: () => license.remove(),
    buyComputers: (count) => license.more(count),
    accounts: () =>
      store.accounts().map(({ secret: _secret, ...row }): Account => ({
        ...row,
        state: states.get(row.id)?.state ?? 'connecting',
        error: states.get(row.id)?.error ?? '',
        unread: store.unread(row.id),
        folders: store.publicFolders(row.id),
        groups: store.groups(row.id),
        blocked: store.blocked(row.id),
        aliases: row.aliases.map((one) =>
          one.by
            ? {
                ...one,
                unread: store.unread(row.id, '', one.address),
                ...addresses.about(one),
              }
            : one,
        ),
        waiting: addresses.waiting(row.id),
        fresh: (store.role(row.id, 'inbox')?.low_uid ?? null) === null,
      })),
    discover,
    domain: lookAt,
    cloudflare: (domain) => addresses.known(domain),
    cloudflareKey: (domain, key) => addresses.saveKey(domain, key),
    cloudflareConnect: (domain) => addresses.connect(domain),
    makeAddress: (input) => addresses.make(input),
    async makeMailbox(raw) {
      const { address, name, key, note } = await addresses.settle(raw)
      if (key) return { state: 'key', note: key }
      const secret: Secret = { kind: 'password', password: '' }
      const id = store.addAccount({
        email: address,
        name,
        provider: 'cloudflare',
        auth: 'password',
        username: address,
        secret: await deps.encrypt(JSON.stringify(secret)),
        imap: PLACE,
        smtp: PLACE,
      })
      store.setNote(seenKey(id), '')
      joined(id)
      begin(id)
      deps.emit({ type: 'accounts' })
      return { state: 'ready', note }
    },
    async dropMailbox(accountId) {
      const row = store.account(accountId)
      if (row?.provider !== 'cloudflare') throw new Error('This account is gone.')
      await addresses.clear(row.email)
      await api.removeAccount(accountId)
    },
    dropAddress: (accountId, address) => addresses.drop(accountId, address),
    sendFrom: (accountId, address, on) => addresses.send(accountId, address, on),
    tuneAddress: (accountId, address, patch) => addresses.tune(accountId, address, patch),
    moveAddress: (accountId, address, to) => addresses.move(accountId, address, to),
    repairAddress: (accountId, address) => addresses.repair(accountId, address),
    checkAddress: (address) => addresses.check(address),
    hushWarning: (id) => addresses.hush(id),
    async addAccount(input) {
      const email = input.email.trim().toLowerCase()
      refuseTwice(email)
      const name = await verify(input)
      const secret: Secret = { kind: 'password', password: input.password }
      const id = store.addAccount({
        email,
        name,
        provider: input.provider,
        auth: 'password',
        username: input.username,
        secret: await deps.encrypt(JSON.stringify(secret)),
        imap: input.imap,
        smtp: input.smtp,
      })
      joined(id)
      begin(id)
      deps.emit({ type: 'accounts' })
      return id
    },
    async addOAuth({ email: raw, name, provider }) {
      const email = raw.trim().toLowerCase()
      refuseTwice(email)
      const settings = store.settings()
      const client =
        provider === 'gmail'
          ? { id: settings.googleClientId, secret: await clientSecret() }
          : { id: settings.microsoftClientId, secret: '' }
      if (!client.id) throw new Error('Add a client ID first.')
      const secret = await signIn(provider, client, email, deps.openExternal)
      const found = await discover(email)
      const { imap } = ENDPOINTS[provider]
      const smtp = found.provider === provider ? found.smtp : ENDPOINTS[provider].smtp
      const probe = await imapClient(imap, { user: email, accessToken: secret.accessToken })
      try {
        await probe.connect()
        await probe.logout()
      } catch (error) {
        probe.close()
        throw new Error('You signed in, but the mailbox didn’t open. Is this the right address?', {
          cause: error,
        })
      }
      const id = store.addAccount({
        email,
        name: name.trim(),
        provider,
        auth: 'oauth',
        username: email,
        secret: await deps.encrypt(JSON.stringify(secret)),
        imap,
        smtp,
      })
      secrets.set(id, secret)
      joined(id)
      begin(id)
      deps.emit({ type: 'accounts' })
      return id
    },
    updateAccount(id, patch) {
      store.updateAccount(id, {
        ...(patch.name === undefined ? {} : { name: patch.name }),
        ...(patch.signature === undefined ? {} : { signature: patch.signature }),
        ...(patch.aliases ? { aliases: aliasesFor(id, patch.aliases) } : {}),
        ...(patch.away ? { away: patch.away } : {}),
      })
      if (patch.aliases) changed(id)
      deps.emit({ type: 'accounts' })
    },
    async updatePassword(id, password) {
      const row = store.account(id)
      if (!row) throw new Error('This account is gone.')
      // These have no password. What lets the app in is the key for the whole domain.
      if (row.provider === 'cloudflare')
        await addresses.saveKey(row.email.split('@')[1] ?? '', password)
      else {
        await verify({ ...row, password })
        await keep(id, { kind: 'password', password })
      }
      need(id).restart()
    },
    reconnect: (id) => need(id).restart(),
    moveAccount(id, to) {
      store.moveAccount(id, to)
      deps.emit({ type: 'accounts' })
    },
    async removeAccount(id) {
      const sync = syncs.get(id)
      syncs.delete(id)
      states.delete(id)
      reviewed.delete(id)
      secrets.delete(id)
      await sync?.stop()
      store.removeAccount(id)
      await addresses.tidy().catch(() => {})
      await sweep().catch(() => {})
      deps.emit({ type: 'accounts' })
      badge()
    },
    counts: (accountId, only) => store.counts(accountId, only),
    unreadIn: (accountId, view, only) => store.unreadIn(accountId, view, only),
    threads: (accountId, view, limit, sort, only, part) => {
      const page = store.threads(accountId, view, limit, sort, undefined, only, part)
      const waiting = each(accountId).some((id) => folderFor(id, view)?.complete === 0)
      return { ...page, more: page.more || waiting, waiting }
    },
    async older(accountId, view) {
      const got = await Promise.all(
        each(accountId).map(async (id) => {
          const folder = folderFor(id, view)
          if (!folder || folder.complete) return false
          const sync = need(id)
          if (folder.low_uid === null) {
            await sync.syncFolder(folder.id)
            return true
          }
          return (await sync.older(folder.id)) > 0
        }),
      )
      return got.some(Boolean)
    },
    async searchServer(accountId, query) {
      const got = await Promise.all(
        each(accountId).map((id) =>
          need(id)
            .searchServer(query)
            .catch(() => 0),
        ),
      )
      return got.reduce((sum, one) => sum + one, 0)
    },
    thread(accountId, threadId) {
      const now = store.thread(accountId, threadId)
      if (now?.messages.some((message) => !message.loaded))
        syncs
          .get(now.accountId)
          ?.loadThread(threadId)
          .then((did) => did && changed(now.accountId))
          .catch(() => {})
      return now
    },
    async inline(messageId) {
      const out: Record<string, string> = {}
      const files = store.inlineFiles(messageId).filter((file) => file.size <= MAX_INLINE)
      await Promise.all(
        files.map(async (file) => {
          const found = await fileOf(file.id).catch(() => null)
          const data = found && (await readFile(found.path).catch(() => null))
          if (data) out[file.cid] = `data:${file.type};base64,${data.toString('base64')}`
        }),
      )
      return out
    },
    act(threadIds, action) {
      const over = action === 'archive' || action === 'trash' ? store.finish(threadIds) : []
      const { undo, accounts } = store.act(threadIds, action)
      const moved = undo.map((one) => one.id)
      const wasJunk = undo.filter((one) => one.folder && store.folder(one.folder)?.role === 'junk')
      if (action === 'junk') guard.decide(moved, 'spam')
      const sorted = action.startsWith('folder:')
      if ((action === 'inbox' || sorted) && wasJunk.length)
        guard.decide(
          wasJunk.map((one) => one.id),
          'good',
        )
      if (action === 'archive' || action === 'star' || (sorted && !wasJunk.length))
        guard.decide(moved, 'keep')
      poke(accounts)
      return [...undo, ...over]
    },
    undo(all: Undo) {
      const token = all.filter((one) => one.done === undefined)
      const role = (id: number | null) => (id ? store.folder(id)?.role : null)
      const crossed = token.filter(
        (one) => (role(store.placeOf(one.id)) === 'junk') !== (role(one.folder) === 'junk'),
      )
      const { accounts, missed } = store.undo(all)
      poke(accounts)
      guard.forget(crossed.map((one) => one.id))
      return missed
    },
    snooze(threadIds, until) {
      const accounts = new Set<number>()
      const undo: Undo = []
      // It comes back to the inbox, so it has to be there.
      const outside =
        until > 0 ? threadIds.filter((id) => store.thread(0, id)?.role !== 'inbox') : []
      for (const id of outside) {
        const role = store.thread(0, id)?.role
        if (role === 'trash' || role === 'junk')
          throw new Error(`Take it out of ${role === 'trash' ? 'Trash' : 'Spam'} first.`)
        if (!store.incomingIn(id).length)
          throw new Error('Only mail you got can come back later. For your own, use “Remind me”.')
      }
      if (outside.length) {
        const moved = store.act(outside, 'inbox')
        undo.push(...moved.undo)
        poke(moved.accounts)
      }
      for (const id of threadIds) {
        const accountId = store.snooze(id, until)
        if (accountId !== undefined) accounts.add(accountId)
      }
      for (const id of accounts) changed(id)
      schedule()
      return undo
    },
    categorize(accountId, address, category) {
      store.categorize(accountId, address.toLowerCase(), category)
      changed(accountId)
    },
    subscriptions: (accountId) => store.subscriptions(accountId),
    listsToLeave(threadIds) {
      const lists = new Map<string, ListTarget>()
      for (const { accountId, address, messageId, unsubscribe, left, date } of store.selectedLists(
        threadIds,
      )) {
        const key = listKey(accountId, address)
        if (lists.has(key) || leaving.has(key) || hasLeft(left, date)) continue
        const { web, mail } = waysOut(unsubscribe)
        if (!URL.canParse(web) && !readMailto(mail)) continue
        lists.set(key, { accountId, address, messageId })
      }
      return [...lists.values()]
    },
    async leaveLists(lists) {
      const result: LeaveResult = { sent: 0, manual: [], failed: [], skipped: 0 }
      // Reserve the entire selection before the first network call.
      const reserved = lists.filter(({ accountId, address, messageId }) => {
        const key = listKey(accountId, address)
        if (!messageId || leaving.has(key)) return false
        leaving.add(key)
        return true
      })
      result.skipped = lists.length - reserved.length
      for (const list of reserved) {
        const { accountId, address, messageId } = list
        try {
          const answer = await requestLeave(accountId, address, messageId, true)
          if (!answer) result.skipped++
          else if (answer.how === 'page' || answer.how === 'write') result.manual.push(list)
          else result.sent++
        } catch {
          result.failed.push(list)
        } finally {
          leaving.delete(listKey(accountId, address))
        }
      }
      return result
    },
    labels: () => store.labels(),
    saveLabel({ id, name, color, icon, about, on }) {
      const clean = name.trim().slice(0, 30)
      if (!clean) throw new Error('Give the label a name.')
      const before = store.labels().find((one) => one.id === id)
      const next = {
        name: clean,
        color: isColor(color) ? color : ('' as const),
        icon: (icon ?? before?.icon ?? '').replace(/[^a-z-]/g, '').slice(0, 24),
        about: about.trim().slice(0, 400),
        on,
      }
      const saved = store.saveLabel({ ...(id ? { id } : {}), ...next })
      deps.emit({ type: 'labels' })
      if (before?.about === next.about && before.on === on)
        for (const one of store.accounts()) changed(one.id)
      else void relabel()
      return saved
    },
    removeLabel(id) {
      store.removeLabel(id)
      deps.emit({ type: 'labels' })
      void relabel()
    },
    setLabel(threadIds, label) {
      if (label > 0 && !store.labels().some((one) => one.id === label)) return
      for (const id of threadIds) {
        const accountId = store.setLabel(id, label)
        if (accountId !== undefined) changed(accountId)
      }
    },
    finish(threadIds) {
      const undo = store.finish(threadIds)
      for (const id of new Set(threadIds.map((one) => store.threadAccount(one))))
        if (id !== undefined) changed(id)
      return undo
    },
    shelves: (accountId, only) => store.shelves(accountId, only),
    reopen(threadIds) {
      const accounts = new Set(threadIds.map((one) => store.reopen(one)))
      for (const id of accounts) if (id !== undefined) changed(id)
    },
    expect(threadId, until) {
      const accountId = store.expect(threadId, until)
      if (accountId !== undefined) changed(accountId)
      schedule()
    },
    async leaveList(accountId, address, messageId = 0) {
      const who = address.trim().toLowerCase()
      const key = listKey(accountId, who)
      if (leaving.has(key)) throw new Error('Already unsubscribing from this sender.')
      leaving.add(key)
      try {
        const answer = await requestLeave(accountId, who, messageId, false)
        if (!answer) throw new Error('This sender didn’t add a way to unsubscribe.')
        return answer
      } finally {
        leaving.delete(key)
      }
    },
    markLeft(accountId, address) {
      store.leave(accountId, address.trim().toLowerCase(), Date.now())
      changed(accountId)
    },
    async addFolder(accountId, name, color = '', icon = '') {
      const clean = cleanFolder(name)
      if (!clean) throw new Error('Give the folder a name.')
      const id = await plainly(accountId, (sync) => sync.addFolder(clean))
      if (color && isColor(color)) store.colorFolder(id, color)
      if (isIcon(icon)) store.iconFolder(id, icon)
      deps.emit({ type: 'accounts' })
      changed(accountId)
      return id
    },
    async changeFolder(id, { name, color, icon }) {
      const folder = store.folder(id)
      if (!folder || folder.role) throw new Error('This folder is gone.')
      if (color !== undefined && isColor(color)) store.colorFolder(id, color)
      if (icon !== undefined && isIcon(icon)) store.iconFolder(id, icon)
      const clean = name === undefined ? '' : cleanFolder(name)
      if (clean && clean !== folder.name) {
        const moved = await plainly(folder.account_id, (sync) => sync.renameFolder(id, clean))
        rekey(folder.account_id, new Map(moved.map((one) => [one.from, one.to])))
      }
      deps.emit({ type: 'accounts' })
      changed(folder.account_id)
    },
    async removeFolder(id) {
      const folder = store.folder(id)
      if (!folder) return
      await plainly(folder.account_id, (sync) => sync.removeFolder(id))
      rekey(folder.account_id, new Map([[folder.path, null]]))
      deps.emit({ type: 'accounts' })
      changed(folder.account_id)
    },
    addGroup(accountId, name, addresses) {
      const id = store.addGroup(accountId, name.trim().slice(0, 40) || 'New category', addresses)
      changed(accountId)
      return id
    },
    renameGroup(id, name) {
      const clean = name.trim().slice(0, 40)
      const accountId = clean ? store.renameGroup(id, clean) : undefined
      if (accountId !== undefined) changed(accountId)
    },
    removeGroup(id) {
      const accountId = store.removeGroup(id)
      if (accountId !== undefined) changed(accountId)
    },
    trustImages(accountId, address) {
      store.trustImages(accountId, address)
      changed(accountId)
    },
    mute(threadIds, on) {
      const list = threadIds.filter((one) => store.isMuted(one) !== on)
      if (!list.length) return
      const { undo, accounts } = on ? store.act(list, 'archive') : store.act([], 'archive')
      const over = on ? store.finish(list) : []
      const turn = (now: boolean) => {
        list.forEach((one) => store.mute(one, now))
        poke(new Set([...accounts, ...list.flatMap((one) => store.threadAccount(one) ?? [])]))
      }
      turn(on)
      didIt(
        on ? 'Muted. New answers skip the inbox' : 'New answers come to the inbox again',
        () => {
          turn(!on)
          api.undo([...undo, ...over])
        },
      )
    },
    block(accountId, address, on) {
      const who = address.trim().toLowerCase()
      const mine = store.accounts().some((one) => ownAddresses(one).includes(who))
      if (mine) throw new Error('That’s your own address.')
      const undo = on ? store.inboxFrom(accountId, who) : []
      const turn = (now: boolean) => {
        store.block(accountId, who, now)
        deps.emit({ type: 'accounts' })
      }
      turn(on)
      if (undo.length)
        store.place(
          undo.map((one) => one.id),
          store.role(accountId, 'junk') ? 'junk' : 'trash',
        )
      poke([accountId])
      didIt(on ? `Blocked ${who}` : `Unblocked ${who}`, () => {
        turn(!on)
        store.undo(undo)
        poke([accountId])
      })
    },
    templates: () => store.templates(),
    saveTemplate({ id, name, subject, html }) {
      const called = name.trim().slice(0, 80)
      if (!called) throw new Error('Give it a name.')
      const saved = store.saveTemplate({ ...(id ? { id } : {}), name: called, subject, html })
      deps.emit({ type: 'templates' })
      return saved
    },
    removeTemplate(id) {
      const it = store.templates().find((one) => one.id === id)
      if (!it) return
      store.removeTemplate(id)
      deps.emit({ type: 'templates' })
      didIt('Template deleted', () => {
        store.saveTemplate({ name: it.name, subject: it.subject, html: it.html })
        deps.emit({ type: 'templates' })
      })
    },
    readAll(accountId, view, only) {
      const { rows } = store.threads(accountId, view, 100_000, 'newest', undefined, only)
      const ids = rows.flatMap((one) => (one.unread ? [one.id] : []))
      if (!ids.length) return 0
      const undo = api.act(ids, 'read')
      didIt(`${ids.length === 1 ? 'One mail' : `${ids.length} mails`} marked as read`, () =>
        api.undo(undo),
      )
      return ids.length
    },
    async empty(accountId, role) {
      let count = 0
      const jobs: Promise<unknown>[] = []
      for (const account of store.accounts()) {
        if (accountId && account.id !== accountId) continue
        const folder = store.role(account.id, role)
        const sync = syncs.get(account.id)
        if (!folder || !sync) continue
        count += store.emptyFolder(folder.id)
        changed(account.id)
        if (sync instanceof AccountSync) jobs.push(sync.emptyFolder(folder.id))
        else sync.pushSoon()
      }
      const done = await Promise.allSettled(jobs)
      if (done.some((one) => one.status === 'rejected'))
        throw new Error('Not everything could be deleted on the server. Try again in a moment.')
      return count
    },
    rules: () => store.rules(),
    saveRule(rule) {
      if (!hasCondition(rule)) throw new Error('Say which mail the rule is for.')
      if (!doesSomething(rule)) throw new Error('Pick what happens with that mail.')
      const id = store.saveRule(rule)
      deps.emit({ type: 'rules' })
      return id
    },
    removeRule(id) {
      const rule = store.rules().find((one) => one.id === id)
      if (!rule) return
      store.removeRule(id)
      deps.emit({ type: 'rules' })
      didIt('Rule deleted', () => {
        store.saveRule({ ...rule, id: 0 })
        deps.emit({ type: 'rules' })
      })
    },
    runRule(id) {
      const rule = store.rules().find((one) => one.id === id)
      if (!rule) return 0
      const before = store.transaction(() =>
        store.inInbox(rule.accountId).flatMap((one) => {
          const mail = store.facts(one)
          const change = mail && fitsRule(rule, mail) ? store.obey(one, [rule]) : null
          return change && JSON.stringify(change.before) !== JSON.stringify(change.after)
            ? [change.before]
            : []
        }),
      )
      const accounts = new Set(before.map((one) => one.account_id))
      poke(accounts)
      if (before.length)
        didIt(`${before.length === 1 ? 'One mail' : `${before.length} mails`} sorted`, () => {
          store.transaction(() => before.forEach((one) => store.setAs(one)))
          poke(accounts)
        })
      return before.length
    },
    trustSender(accountId, threadId) {
      guard.decide(store.incomingIn(threadId), 'good')
      changed(accountId)
    },
    async logo(site) {
      if (!store.settings().logos || !/^[a-z0-9.-]+\.[a-z0-9-]+$/.test(site)) return ''
      const already = lookingFor.get(site)
      if (already) return already
      const job = logoFor(site).finally(() => lookingFor.delete(site))
      lookingFor.set(site, job)
      return job
    },
    async invite(messageId) {
      const found = store.calendarFile(messageId)
      if (!found) return null
      const invite = await inviteOf(found.id)
      if (!invite) return null
      return { ...invite, answer: store.answerTo(found.account_id, invite), fileId: found.id }
    },
    async answerInvite(messageId, answer) {
      const found = store.calendarFile(messageId)
      const account = found && store.account(found.account_id)
      const invite = found && (await inviteOf(found.id))
      const said = SAID[answer]
      if (!account || !invite?.organizer || !said)
        throw new Error('This invitation can’t be answered from here.')
      // Calendars only take an answer from an address that was invited.
      const mine = ownAddresses(account)
      const me = invite.guests.find((one) => mine.includes(one.address))?.address ?? account.email
      const [subject, text] = said
      const file = answerFile(invite, { name: account.name, address: me }, answer)
      const words = `${account.name || me} ${text}\n\n${invite.title}`
      const sync = syncs.get(account.id)
      try {
        if (sync instanceof ResendSync) {
          const draft = blankDraft(account, {
            to: [invite.organizer],
            subject: `${subject}: ${invite.title}`,
          })
          const type = 'text/calendar; charset=utf-8; method=REPLY'
          const files = [{ name: 'invite.ics', data: Buffer.from(file), type }]
          await sync.send(draft, textToHtml(words), files)
        } else {
          const { raw, envelope } = await inviteAnswer(
            account,
            senderOf(account, me)?.address ?? account.email,
            invite.organizer.address,
            `${subject}: ${invite.title}`,
            words,
            file,
          )
          await hand(account, envelope, raw)
        }
      } catch (error) {
        throw new Error(explain(error, account.smtp.host), { cause: error })
      }
      store.setAnswer(account.id, invite, answer)
      store.finish([found.thread_id])
      changed(account.id)
    },
    async preview(id) {
      const { file, path } = await fileOf(id)
      const look = lookOf(file.name)
      if (!look) throw new Error('Keni Mail can’t show this kind of file.')
      const data = await readFile(path)
      if (look !== 'text') return { data: new Uint8Array(data), text: '', cut: false }
      const part = data.subarray(0, MOST_TEXT)
      return { data: null, text: readable(part), cut: data.length > part.length }
    },
    async openAttachment(id) {
      const name = store.attachment(id)?.name ?? ''
      if (name && !opens(name))
        throw new Error(
          'Keni Mail doesn’t open this kind of file. Save it if you trust the sender.',
        )
      const { path } = await fileOf(id)
      await deps.openPath(path)
    },
    async saveAttachment(id, dir) {
      const { path } = await fileOf(id)
      const target = await freeName(dir, basename(path))
      await copyFile(path, target)
      await chmod(target, 0o644)
      await quarantine(target)
      return target
    },
    drafts: (accountId) => store.drafts(accountId),
    draft: (id) => store.draft(id),
    saveDraft(draft) {
      const before = store.draft(draft.id)
      if (before?.state === 'sending') return
      store.saveDraft({ ...draft, state: 'draft', sendAt: 0, error: '' })
      changed(draft.accountId)
    },
    deleteDraft(id, serverId = 0) {
      const draft = store.draft(id)
      if (draft?.state === 'sending') throw new Error('Too late, it’s already being sent.')
      store.deleteDraft(id)
      tries.delete(id)
      const copy = draft?.serverId || serverId
      const owner = (copy ? store.trashMessage(copy) : undefined) ?? draft?.accountId
      if (owner) poke([owner])
    },
    async serverDraft(accountId, threadId) {
      const now = await whole(accountId, threadId)
      const message = now?.messages.findLast((one) => one.draft)
      if (!now || !message) return null
      if (!message.loaded)
        throw new Error('This draft isn’t here yet. Check your connection and try again.')
      const spot = store.spotOf(message.id)
      const sync = syncs.get(now.accountId)
      const bcc =
        spot?.srv_uid && sync instanceof AccountSync
          ? await sync.bccOf(spot.srv_folder_id, spot.srv_uid).catch(() => null)
          : null
      return { message, bcc }
    },
    send(id, at) {
      const draft = store.draft(id)
      if (!draft) throw new Error('That draft is gone.')
      if (draft.state === 'sending') throw new Error('It’s already being sent.')
      tries.delete(id)
      if (![...draft.to, ...draft.cc, ...draft.bcc].length)
        throw new Error('Add someone to send it to.')
      store.setDraftState(id, 'scheduled', at)
      changed(draft.accountId)
      schedule()
    },
    unsend(id) {
      const draft = store.draft(id)
      if (!draft || draft.state === 'sending') return null
      tries.delete(id)
      store.setDraftState(id, 'draft', 0)
      changed(draft.accountId)
      schedule()
      return store.draft(id)
    },
    contacts: (accountId, query, everyone) => store.contacts(accountId, query, everyone),
    settings: () => shown(store.settings()),
    setSettings({ googleClientSecret, ...patch }) {
      const now = shown(store.setSettings(patch))
      if (googleClientSecret !== undefined) seal(googleClientSecret)
      const keys = Object.keys(patch)
      if (patch.aiServers) {
        const there = patch.aiServers.map((one) => `${MCP}${one.id}`)
        const gone = store.notes(MCP).filter(({ key }) => !there.includes(MCP + key))
        for (const { key } of gone) store.setSecret(MCP + key, '')
        void brain?.servers.forget(gone.map(({ key }) => Number(key)))
      }
      const doors = keys.some((key) => DOOR.has(key))
      const mind = keys.some((key) => MIND.has(key))
      if (doors || mind) applyAi(doors, mind)
      if ('followDays' in patch) {
        for (const one of store.accounts()) changed(one.id)
        schedule()
      }
      deps.emit({ type: 'settings' })
      return googleClientSecret === undefined
        ? now
        : { ...now, googleClientSecret: googleClientSecret && 'saved' }
    },
    sync: (accountId) => each(accountId).forEach((id) => void need(id).sync()),
    ai: async () => (await think()).ai.info(),
    connectDesktop: async (on) => (await think()).ai.connectDesktop(on),
    aiApps: async () => (await think()).ai.apps(),
    connectApp: async (id, on) => (await think()).ai.connect(id, on),
    asks: () => brain?.ai.asks() ?? [],
    answerAsk: (id, yes) => brain?.ai.answer(id, yes),
    signIns: () => brain?.ai.signIns() ?? [],
    answerSignIn: (id, yes, hidden = []) => brain?.ai.answerSignIn(id, yes, hidden),
    askSignIn: (app) => brain?.ai.askSignIn(app),
    signOut: (app) => brain?.ai.signOut(app),
    undoAi(key) {
      const mine = undos.get(key)
      undos.delete(key)
      if (mine) mine()
      else brain?.ai.undo(key)
    },
    editing(id) {
      writing = id
      brain?.ai.editing(id)
    },
    local: async () => (await think()).mate.look(),
    pullModel: async (name) => (await think()).mate.pull(name),
    stopPull: () => brain?.mate.stopPull(),
    saveKey: async (cloud, key) => (await think()).mate.saveKey(cloud, key),
    removeKey: async (cloud) => (await think()).mate.removeKey(cloud),
    chat: () => brain?.mate.chat() ?? { lines: [], doing: '', busy: false },
    say: (text, threadId) => brain?.mate.say(text, threadId),
    stopChat: () => brain?.mate.stop(),
    clearChat: () => brain?.mate.clear(),
    async suggest(threadId) {
      const accountId = store.threadAccount(threadId)
      if (accountId === undefined) throw new Error('This mail is gone.')
      return (await think()).mate.suggest(accountId, threadId)
    },
    rewrite: async (text, how) => (await think()).mate.rewrite(text, how),
    async brief(threadId, what) {
      const accountId = store.threadAccount(threadId)
      if (accountId === undefined) throw new Error('This mail is gone.')
      return (await think()).mate.brief(accountId, threadId, what)
    },
    checkServer: async (id) => (await think()).servers.check(id),
    signInServer: async (id) => (await think()).servers.signIn(id),
    keyServer: async (id, key) => (await think()).servers.key(id, key),
    changelog,
  }

  async function load(): Promise<Brain> {
    const [door, mind, more] = await Promise.all([
      import('./ai.ts'),
      import('./mate.ts'),
      import('./servers.ts'),
    ])
    if (closed) throw new Error('Keni Mail is closing.')
    const ai = door.createAi({
      dir: deps.dir,
      place: { app: '', desktop: '', downloads: deps.dir, ...deps.ai },
      wait: deps.ai?.wait,
      store,
      api,
      allowed: open,
      emit: deps.emit,
      file: async (id) => (await fileOf(id)).path,
      whole,
    })
    ai.editing(writing)
    const servers = more.createServers({
      list: () => store.settings().aiServers,
      async read(id) {
        const text = store.note(`${MCP}${id}`)
        return text && deps.decrypt(text)
      },
      async write(id, text) {
        store.setSecret(`${MCP}${id}`, text && (await deps.encrypt(text)))
      },
      openExternal: deps.openExternal,
    })
    const mate = mind.createMate({
      servers,
      kit: ai.kit,
      base: deps.ollama?.base,
      rest: deps.ollama?.rest,
      clouds: deps.clouds,
      keys: {
        has: (cloud) => !!store.note(`key-${cloud}`),
        read: (cloud) => deps.decrypt(store.note(`key-${cloud}`)),
        async write(cloud, key) {
          store.setSecret(`key-${cloud}`, key && (await deps.encrypt(key)))
        },
      },
      allowed: open,
      emit: deps.emit,
      changed,
    })
    return (brain = { ai, mate, servers })
  }
  const think = () => (brains ??= load())

  /** Does nothing while the AI is off and was never on. */
  /** Nobody was asked about a new account yet, so the AI apps that are in don’t see it. */
  function joined(id: number) {
    brain?.ai.joined(id)
    const apps = Object.entries(store.settings().aiApps)
    if (!apps.some(([, one]) => one.ok)) return
    const aiApps = Object.fromEntries(
      apps.map(([app, one]) => [app, one.ok ? { ...one, hidden: [...one.hidden, id] } : one]),
    )
    store.setSettings({ aiApps })
    deps.emit({ type: 'settings' })
  }
  function applyAi(doors = true, mind = true) {
    if (!brains && !store.settings().ai) return
    void think()
      .then(({ ai, mate }) => {
        if (doors) void ai.apply()
        if (mind) mate.apply()
      })
      .catch(() => {})
  }
  // The mail comes first.
  if (store.settings().ai) starting = setTimeout(applyAi, deps.ai?.wait ?? 700)

  if (open()) for (const account of store.accounts()) begin(account.id)
  void tick()
  // What an older version got wrong must not be seen again. The rest of the cleaning can wait.
  if (store.version() === 1) {
    store.forgetMissingLogos()
    store.forgetHeads()
    store.version(2)
  } else if (store.version() === 4) {
    store.forgetFailed()
    store.version(5)
  }
  void calm.then(() => {
    if (closed) return
    void tidy()
    void sweep().catch(() => {})
  })

  const guarded = new Proxy(api, {
    get(target, name: EngineMethod) {
      const method = target[name]
      if (typeof method !== 'function' || ALWAYS.has(name) || open()) return method
      return () => {
        throw new Error('Keni Mail needs a license key first.')
      }
    },
  })

  return {
    api: guarded,
    store,
    newId: () => randomUUID(),
    async close() {
      checks.forEach(clearTimeout)
      clearTimeout(starting)
      await brains?.catch(() => {})
      brain?.mate.close()
      await Promise.race([
        brain?.ai.close().catch(() => {}),
        new Promise((done) => setTimeout(done, 2000).unref()),
      ])
      const soon = !open() ? [] : store.dueDrafts(Date.now() + store.settings().undoSeconds * 1000)
      await Promise.all([...running, ...soon.map((draft) => deliver(draft.id))])
      let patience: NodeJS.Timeout | undefined
      await Promise.race([
        Promise.all([...syncs.values()].map((sync) => sync.flush().catch(() => {}))),
        new Promise((done) => (patience = setTimeout(done, 2000))),
      ])
      clearTimeout(patience)
      closed = true
      clearTimeout(timer)
      closePhone()
      await addresses.close()
      for (const one of pending.values()) clearTimeout(one)
      await Promise.all([...syncs.values()].map((sync) => sync.stop()))
      store.close()
    },
  }
}

const KEEP = 7 * 24 * 60 * 60_000

function safeName(name: string) {
  const clean = basename(honest(name).replace(/[\\/:*?"<>|]/g, '-')).replace(/^\.+/, '')
  const end = extname(clean).slice(0, 24)
  return clean ? clean.slice(0, clean.length - extname(clean).length).slice(0, 150) + end : 'file'
}

async function quarantine(path: string) {
  if (process.platform === 'win32')
    await writeFile(`${path}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n').catch(() => {})
  if (process.platform !== 'darwin') return
  const when = Math.floor(Date.now() / 1000).toString(16)
  const value = `0081;${when};Keni Mail;${randomUUID().toUpperCase()}`
  await run('/usr/bin/xattr', ['-w', 'com.apple.quarantine', value, path])
}

async function freeName(dir: string, name: string) {
  const end = extname(name)
  const base = name.slice(0, name.length - end.length)
  for (let n = 0; ; n++) {
    const path = join(dir, n ? `${base} ${n + 1}${end}` : name)
    if (!(await stat(path).catch(() => null))) return path
  }
}
