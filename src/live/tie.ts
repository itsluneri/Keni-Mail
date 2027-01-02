import {
  owner,
  settings,
  type Folder,
  type Owner,
  type Rule as PageRule,
  type Settings,
  type Template as PageTemplate,
} from '../../design/settings.ts'
import { gate } from '../../design/gate.tsx'
import { mind } from '../../design/source.ts'
import { wordsOf } from '../../design/threads.ts'
import type { Running } from '../shared/running.ts'
import { blankRule, type Rule } from '../shared/rules.ts'
import { textToHtml } from '../shared/escape.ts'
import { timeLeft } from '../shared/shop.ts'
import type {
  Account,
  Label,
  License,
  LocalInfo,
  Settings as Kept,
  Sorted,
  Template,
} from '../shared/types.ts'
import { bridge, engine } from '../web/engine.ts'

/**
 * The settings of the page and those of the engine. What is changed on the page goes to the engine right after,
 * one thing after the other, and what the engine knows better comes back.
 */

export const known = {
  accounts: [] as Account[],
  rules: [] as Rule[],
  templates: [] as Template[],
  settings: undefined as Kept | undefined,
}

export const accountAt = (address: string) => {
  const it = address.toLowerCase()
  return (
    known.accounts.find(({ email }) => email === it) ??
    known.accounts.find(({ aliases }) => aliases.some((one) => one.by && one.address === it))
  )
}
export const addressAt = (id: number) => known.accounts.find((one) => one.id === id)?.email ?? ''

/** A folder of the page is every folder with this name, one in each account that has it. */
export const foldersNamed = (name: string) =>
  known.accounts.flatMap((account) =>
    account.folders
      .filter((one) => !one.role && one.name === name)
      .map((one) => ({ ...one, accountId: account.id })),
  )
/** The one of the page that a real one belongs to. */
export function folderFor(id: number) {
  const name = known.accounts.flatMap((one) => one.folders).find((one) => one.id === id)?.name
  return settings.get().folders.find((one) => one.name === name)?.id
}

// ---- from the engine

const day = (at: number) => {
  if (!at) return ''
  const it = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${it.getFullYear()}-${two(it.getMonth() + 1)}-${two(it.getDate())}`
}

function ownerFrom(one: Account): Owner {
  const { away } = one
  return {
    ...owner(one.email, one.name, one.signature),
    id: one.id,
    aliases: one.aliases,
    provider: one.provider,
    state: one.state,
    error: one.error,
    others: one.aliases.map(({ address }) => address),
    away: {
      on: away.on,
      text: away.text || owner('').away.text,
      until: day(away.until),
    },
  }
}

const CATEGORY: Record<Sorted, string> = {
  important: 'Important',
  news: 'News',
  notifications: 'Notifications',
  other: 'Other',
}

function ruleFrom(rule: Rule): PageRule {
  const { id, on, from, subject, move, category, label, star, read } = rule
  const folder = /^folder:(\d+)$/.exec(move)?.[1]
  const to = folder
    ? (known.accounts.flatMap((one) => one.folders).find((one) => one.id === Number(folder))
        ?.name ?? '')
    : move
      ? `${move[0]!.toUpperCase()}${move.slice(1)}`
      : (CATEGORY[category as Sorted] ?? '')
  return { id, on, from, subject, to, label, star, read }
}

const templateFrom = ({ id, name, html }: Template): PageTemplate => ({
  id,
  name,
  text: wordsOf(html),
})

/** Keeps the old one if nothing in it is different, so nothing is drawn for no reason. */
const same = <T>(was: T, now: T) => (JSON.stringify(was) === JSON.stringify(now) ? was : now)

function put(patch: Partial<Settings>) {
  const was = settings.get()
  const next = Object.fromEntries(
    Object.entries(patch).flatMap(([name, value]) => {
      const now = same(was[name as keyof Settings] as unknown, value)
      return now === was[name as keyof Settings] ? [] : [[name, now]]
    }),
  )
  if (Object.keys(next).length) settings.load(next)
}

/** The ones only the page knows. They are kept in one piece. */
const LOOK = [
  'layout',
  'row',
  'customs',
  'accountIcons',
  'attached',
  'top',
  'related',
  'keymap',
  'news',
] as const

function fromKept(now: Kept): Partial<Settings> {
  const look = Object.fromEntries(
    LOOK.flatMap((name) => (name in now.look ? [[name, now.look[name]]] : [])),
  ) as Partial<Settings>
  const { read, sort, write, send, delete: gone } = now.aiMay
  const { undoSeconds: undo, followDays: follow } = now
  return {
    ...look,
    theme: now.theme,
    pictures: now.images === 'always',
    undo: ([0, 6, 15, 30] as const).findLast((one) => one <= undo) ?? 6,
    follow: ([0, 2, 3, 7] as const).findLast((one) => one <= follow) ?? 3,
    spam: now.spam,
    logos: now.logos,
    headings: now.headings,
    preview: now.preview,
    senders: now.senders,
    numbers: now.numbers,
    notify: now.notify === 'some' ? 'important' : now.notify,
    sound: now.sound,
    loud: now.soundFor,
    ai: now.ai,
    brain: now.aiFrom,
    model: { local: now.aiModel, ...now.aiCloud },
    sorts: now.aiFrom === 'local' ? now.aiAhead : now.aiAheadCloud,
    may: { read, sort, write, send, delete: gone },
    servers: now.aiServers,
  }
}

export async function loadSettings() {
  known.settings = await engine.settings()
  put(fromKept(known.settings))
}
export async function loadAccounts() {
  known.accounts = await engine.accounts()
  const folders = new Map<string, Folder>()
  for (const one of known.accounts.flatMap((it) => it.folders))
    if (!one.role && !folders.has(one.name))
      folders.set(one.name, { id: one.id, name: one.name, color: one.color })
  put({
    owners: known.accounts.map(ownerFrom),
    folders: [...folders.values()],
    blocked: [
      ...new Set(known.accounts.flatMap(({ blocked }) => blocked.map(({ address }) => address))),
    ],
  })
}
export const loadLabels = async () => put({ labels: (await engine.labels()).filter((it) => it.on) })
export async function loadRules() {
  known.rules = await engine.rules()
  put({ rules: known.rules.map(ruleFrom) })
}
export async function loadTemplates() {
  known.templates = await engine.templates()
  put({ templates: known.templates.map(templateFrom) })
}
export function showLicense({ state, needed, key, used, limit, ends }: License) {
  const trial = needed && state === 'trial' && ends ? ends : 0
  put({
    license: state === 'active' ? key : '',
    seats:
      state !== 'active'
        ? trial
          ? `Trying it, ${timeLeft(trial)}`
          : needed
            ? 'None yet'
            : ''
        : used && limit
          ? `${used} of ${limit} computers`
          : 'Active',
  })
  const locked = needed && state !== 'active' && state !== 'trial' ? state : ''
  const now = gate.get()
  if (now.locked !== locked || now.trial !== trial) gate.save({ locked, trial })
}
export const loadLicense = async () => showLicense(await engine.license())

const showRunning = (now: Running | undefined) =>
  now && put({ stay: now.stay, start: now.start, links: now.mail })
export const loadRunning = async () => showRunning(await bridge.running())

// ---- to the engine

let line = Promise.resolve()
let fails: (error: Error) => void = () => {}
/** One after the other, so a slow one never comes in after a newer one. */
const then = (job: () => Promise<unknown>) => {
  line = line.then(job).then(
    () => {},
    (error: Error) => {
      fails(error)
      // What didn't work should not look as if it had.
      void Promise.all([loadSettings(), loadAccounts(), loadLabels(), loadRules()])
    },
  )
}

/** Names are typed letter by letter. The engine only hears the last one of them. */
const waiting = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>()
function soon(key: string, run: () => void) {
  clearTimeout(waiting.get(key)?.timer)
  const go = () => {
    waiting.delete(key)
    run()
  }
  waiting.set(key, { timer: setTimeout(go, 500), run: go })
}
/** Before the window closes, everything that still waits goes out. */
export const flush = () => {
  for (const { timer, run } of waiting.values()) {
    clearTimeout(timer)
    run()
  }
}

type Listed = { id: number }
/** What is new, gone or different in a list. */
function differ<T extends Listed>(was: T[], now: T[]) {
  const before = new Map(was.map((one) => [one.id, one]))
  const ids = new Set(now.map((one) => one.id))
  return {
    put: now.filter((one) => before.get(one.id) !== one),
    gone: was.filter((one) => !ids.has(one.id)),
  }
}

/** Something new has a number from the page until the engine gives it a real one. */
const real = new Map<string, number>()
const realId = (kind: string, id: number, all: Listed[]) =>
  real.get(`${kind} ${id}`) ?? (all.some((one) => one.id === id) ? id : undefined)

function labels(was: Label[], now: Label[]) {
  const { put: some, gone } = differ(was, now)
  for (const { id } of gone)
    then(async () => {
      await engine.removeLabel(real.get(`label ${id}`) ?? id)
      real.delete(`label ${id}`)
    })
  for (const one of some)
    soon(`label ${one.id}`, () => {
      const it = settings.get().labels.find(({ id }) => id === one.id)
      if (!it?.name.trim()) return
      then(async () => {
        const id = real.get(`label ${it.id}`) ?? (was.some((old) => old.id === it.id) ? it.id : 0)
        const { name, color, icon = '', about, on } = it
        const saved = await engine.saveLabel({ name, color, icon, about, on, ...(id && { id }) })
        if (saved !== it.id) real.set(`label ${it.id}`, saved)
      })
    })
}
/** The label the engine means, for one that was just made on the page. */
export const labelId = (id: number) => real.get(`label ${id}`) ?? id
/** A label that is made and used at once has to be there first. */
export const settled = () => {
  flush()
  return line
}

function folders(was: Folder[], now: Folder[]) {
  const { put: some, gone } = differ(was, now)
  for (const { name } of gone)
    then(async () => {
      for (const { id } of foldersNamed(name)) await engine.removeFolder(id)
    })
  for (const one of some) {
    const old = was.find(({ id }) => id === one.id)
    soon(`folder ${one.id}`, () => {
      const it = settings.get().folders.find(({ id }) => id === one.id)
      if (!it?.name.trim()) return
      then(async () => {
        const mine = old?.name ? foldersNamed(old.name) : []
        const patch = { name: it.name, color: it.color }
        if (mine.length) for (const { id } of mine) await engine.changeFolder(id, patch)
        else {
          const [first] = known.accounts.filter(
            (account) => !['resend', 'cloudflare'].includes(account.provider),
          )
          if (first) await engine.addFolder(first.id, it.name, it.color)
        }
        await loadAccounts()
      })
    })
  }
}

function templates(was: PageTemplate[], now: PageTemplate[]) {
  const { put: some, gone } = differ(was, now)
  for (const { id } of gone)
    then(async () => {
      const there = realId('template', id, known.templates)
      if (there) await engine.removeTemplate(there)
    })
  for (const one of some)
    soon(`template ${one.id}`, () => {
      const it = settings.get().templates.find(({ id }) => id === one.id)
      if (!it?.name.trim()) return
      then(async () => {
        const id = realId('template', it.id, known.templates)
        const old = known.templates.find((known) => known.id === id)
        // Only the words are edited here. If they are the same, their style stays too.
        const html = old && wordsOf(old.html) === it.text ? old.html : textToHtml(it.text)
        const saved = await engine.saveTemplate({
          name: it.name,
          subject: old?.subject ?? '',
          html,
          ...(id && { id }),
        })
        if (saved !== it.id) real.set(`template ${it.id}`, saved)
      })
    })
}

const KINDS = Object.fromEntries(Object.entries(CATEGORY).map(([key, name]) => [name, key]))

function ruleTo(rule: PageRule, old: Rule | undefined): Rule {
  const { on, from, subject, to, label, star, read } = rule
  const folder = foldersNamed(to)[0]
  const move =
    to === 'Archive' || to === 'Trash'
      ? (to.toLowerCase() as 'archive')
      : folder
        ? (`folder:${folder.id}` as const)
        : ''
  return {
    ...(old ?? blankRule()),
    // A folder is in one account, so the rule is for that one.
    ...(folder && !old && foldersNamed(to).length === 1 && { accountId: folder.accountId }),
    on,
    from,
    subject,
    move,
    category: (KINDS[to] as Sorted | undefined) ?? '',
    label: labelId(label),
    star,
    read,
  }
}

function rules(was: PageRule[], now: PageRule[]) {
  const { put: some, gone } = differ(was, now)
  for (const { id } of gone)
    then(async () => {
      const there = realId('rule', id, known.rules)
      if (there) await engine.removeRule(there)
    })
  for (const one of some)
    then(async () => {
      const id = realId('rule', one.id, known.rules)
      const old = known.rules.find((known) => known.id === id)
      const saved = await engine.saveRule(ruleTo(one, old))
      if (saved !== one.id) real.set(`rule ${one.id}`, saved)
      // What is there already gets sorted too.
      if (!old) await engine.runRule(saved)
    })
}

function owners(was: Owner[], now: Owner[]) {
  const ids = now.map(({ address }) => address)
  for (const { address, id } of was)
    if (id && !ids.includes(address)) then(() => engine.removeAccount(id))
  const order = now.flatMap(({ id }) => id ?? [])
  const before = was.flatMap(({ id }) => id ?? []).filter((id) => order.includes(id))
  if (order.length === before.length && order.join() !== before.join())
    then(async () => {
      for (const [to, id] of order.entries()) await engine.moveAccount(id, to)
    })
  for (const one of now) {
    const old = was.find(({ address }) => address === one.address)
    if (!one.id || !old || old === one) continue
    const { id, address } = one
    if (
      old.name === one.name &&
      old.signature === one.signature &&
      old.others === one.others &&
      old.away === one.away
    )
      continue
    soon(`owner ${id}`, () => {
      const it = settings.get().owners.find((other) => other.address === address)
      const account = accountAt(address)
      if (!it || !account) return
      const { away } = it
      const others = it.others.map((other) => other.toLowerCase())
      const kept = account.aliases.filter((alias) => others.includes(alias.address))
      const fresh = others.filter((other) => !kept.some((alias) => alias.address === other))
      const until = away.until ? new Date(`${away.until}T23:59`).getTime() : 0
      const changed =
        away.on !== account.away.on ||
        away.until !== day(account.away.until) ||
        away.text !== (account.away.text || owner('').away.text)
      then(async () => {
        await engine.updateAccount(id, {
          name: it.name,
          signature: it.signature,
          ...((fresh.length || kept.length !== account.aliases.length) && {
            aliases: [...kept, ...fresh.map((other) => ({ name: it.name, address: other }))],
          }),
          ...(changed && {
            away: {
              ...account.away,
              on: away.on,
              text: away.text,
              until,
              from: away.on && !account.away.on ? Date.now() : account.away.from,
            },
          }),
        })
      })
    })
  }
}

/** What the engine calls something of the page. */
function toKept(was: Settings, now: Settings): Partial<Kept> {
  const out: Partial<Kept> = {}
  const { settings: old } = known
  const is = (name: keyof Settings) => was[name] !== now[name]
  if (is('theme')) out.theme = now.theme
  if (is('pictures')) out.images = now.pictures ? 'always' : 'ask'
  if (is('undo')) out.undoSeconds = now.undo
  if (is('follow')) out.followDays = now.follow
  if (is('spam')) out.spam = now.spam
  if (is('logos')) out.logos = now.logos
  if (is('headings')) out.headings = now.headings
  if (is('preview')) out.preview = now.preview
  if (is('senders')) out.senders = now.senders
  if (is('numbers')) out.numbers = now.numbers
  if (is('notify')) out.notify = now.notify
  if (is('sound')) out.sound = now.sound
  if (is('loud')) out.soundFor = now.loud
  if (is('ai')) out.ai = now.ai
  if (is('brain')) out.aiFrom = now.brain
  if (is('model')) {
    const { local, ...cloud } = now.model
    out.aiModel = local
    out.aiCloud = cloud
  }
  if (is('sorts')) out[now.brain === 'local' ? 'aiAhead' : 'aiAheadCloud'] = now.sorts
  if (is('may') && old) out.aiMay = { ...old.aiMay, ...now.may }
  if (is('servers')) out.aiServers = now.servers
  if (LOOK.some(is)) out.look = Object.fromEntries(LOOK.map((name) => [name, now[name]]))
  return out
}

function changed(was: Settings, now: Settings) {
  if (was.brain !== now.brain)
    mind.save(
      now.brain === 'local'
        ? (heard.get('local') ?? { state: 'looking' })
        : { state: now.keys[now.brain] ? 'ready' : 'keyless' },
    )
  const patch = toKept(was, now)
  if (Object.keys(patch).length)
    then(async () => {
      known.settings = await engine.setSettings(patch)
    })
  if (was.labels !== now.labels) labels(was.labels, now.labels)
  if (was.folders !== now.folders) folders(was.folders, now.folders)
  if (was.templates !== now.templates) templates(was.templates, now.templates)
  if (was.rules !== now.rules) rules(was.rules, now.rules)
  if (was.owners !== now.owners) owners(was.owners, now.owners)
  if (was.blocked !== now.blocked)
    then(async () => {
      const more = now.blocked.filter((one) => !was.blocked.includes(one))
      const less = was.blocked.filter((one) => !now.blocked.includes(one))
      for (const { id, blocked } of known.accounts) {
        for (const one of more) await engine.block(id, one, true)
        for (const one of less)
          if (blocked.some(({ address }) => address === one)) await engine.block(id, one, false)
      }
    })
  if (was.stay !== now.stay || was.start !== now.start || was.links !== now.links)
    then(async () => {
      const next: Partial<Running> = {}
      if (was.stay !== now.stay) next.stay = now.stay
      if (was.start !== now.start) next.start = now.start
      if (was.links !== now.links) next.mail = now.links
      showRunning(await bridge.setRunning(next))
    })
}

/** Whoever types keeps what he types: a list that comes back is taken over once nothing waits any more. */
export const isTyping = () => waiting.size > 0

export function tie(failed: (error: Error) => void) {
  fails = failed
  settings.tie(changed)
  addEventListener('beforeunload', flush)
}

/** What is known about each one that can answer, so after a change nothing stands there that was about another one. */
const heard = new Map<Settings['brain'], Partial<ReturnType<typeof mind.get>>>()

export const showMind = (info: LocalInfo) => {
  const { keys = [], from: _, ...rest } = info
  // It can still be about the one that was chosen before.
  heard.set(info.from, rest)
  if (info.from === settings.get().brain) mind.save(rest)
  put({ keys: { claude: keys.includes('claude'), openai: keys.includes('openai') } })
}
