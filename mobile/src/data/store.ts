import * as Clipboard from 'expo-clipboard'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import type { IconName } from '../ui/icons.ts'
import { boxesOf, type Box } from './boxes.ts'
import type { Computer } from './computer.ts'
import { customsFrom, type Custom } from './custom.ts'
import { liveSource } from './live.ts'
import { phone } from './phone'
import { isToday, long, when } from './format.ts'
import {
  askAndroid,
  hello,
  mayNotify,
  notify,
  openPhoneSettings,
  startNotifications,
  tellMany,
} from './notify.ts'
import { nameOf, prefixed } from './people.ts'
import { NO_UPDATE, type Update } from './update.ts'
import type { Handover } from './source.ts'
import type {
  Account,
  Action,
  Attachment,
  Counts,
  Draft,
  NewAccount,
  Scope,
  Shelves,
  Sort,
  Thread,
  ThreadRow,
  Undo,
  View,
} from './types.ts'

/** Mail needs connections that only our own app has. Expo Go and a browser only show the start. */
export const source = liveSource(
  phone ?? (() => Promise.reject(new Error('This only works in the app itself.'))),
)

/** Which new mail makes itself heard. Codes always do, unless everything is off. */
export type Notify = 'important' | 'all' | 'none'
export type Swipe = 'archive' | 'snooze' | 'read' | 'trash' | 'none'
export type Settings = {
  theme: 'system' | 'light' | 'dark'
  right: Swipe
  left: Swipe
  /** How much of the text a row shows: nothing, what fits behind the subject, or a line of its own. */
  preview: 'off' | 'short' | 'long'
  logos: boolean
  headings: boolean
  /** Pictures from the web in a mail. They tell the sender that somebody looks. */
  pictures: boolean
  buzz: boolean
  notify: Notify
  undoSeconds: number
  /** Whether our own question about notifications has been there. */
  asked: boolean
  recent: string[]
  /** Mailboxes that don’t stand in the row, by their key. */
  hidden: string[]
  /** Mailboxes that show what somebody wants to see. */
  customs: Custom[]
}

export type Tab = 'inbox' | 'needs' | 'search'
export type Option = { value: string; text: string; icon?: IconName; danger?: boolean }
export type Sheet =
  | { kind: 'boxes' }
  | {
      kind: 'when'
      title: string
      pick: (at: number) => void
      onCancel?: () => void
      /** It is snoozed already and can come back at once. */
      now?: () => void
    }
  | {
      kind: 'choose'
      title: string
      options: Option[]
      value: string
      pick: (value: string) => void
    }
  | { kind: 'more'; thread: Thread }
  | { kind: 'notify' }
  /** A new version of the app. */
  | { kind: 'update' }
  /** Whether new versions may come from this one. */
  | { kind: 'computer'; at: Computer }
  | {
      kind: 'name'
      title: string
      value: string
      label: string
      go: (name: string) => Promise<void>
    }

export type Toast = { id: number; text: string; ms: number; label?: string; run?: () => void }

export type Sub =
  | { kind: 'add' }
  | { kind: 'account'; id: number }
  | { kind: 'boxes' }
  /** Makes a mailbox, or changes the one with this number. */
  | { kind: 'box'; id: number }
  | { kind: 'lists' }
  | { kind: 'scan' }
  /** What came over from the computer, and how far each of it is. */
  | { kind: 'synced'; fresh: number }

export type Open = { id: string; row: ThreadRow }

export type State = {
  settings: Settings
  /** False until the mail is there for the first time. */
  ready: boolean
  /** Why there can’t be any mail at all. */
  broken: string
  accounts: Account[]
  scope: Scope
  counts: Counts
  tab: Tab
  view: View
  /** Inside the inbox: everything, or only one kind of mail. */
  sort: Sort
  rows: ThreadRow[] | null
  /** Whether there are older ones than those. */
  more: boolean
  /** Goes up with every change in the mail, also with those a list doesn’t show. */
  version: number
  shelves: Shelves | null
  /** What stands in the search field, and the filters beside it. */
  typed: string
  filters: string[]
  /** What `found` belongs to. It follows a moment later. */
  query: string
  found: ThreadRow[] | null
  /** The open mail, and the list its row stands in. */
  open: Open | null
  /** The mails below it, when one was opened out of another. Going back leads to the last one. */
  trail: Open[]
  writing: Draft | null
  /** The button the writing page grew out of, or `list` for a draft. */
  from: string
  settingsOpen: boolean
  /** A page on top of that, or of the lists. */
  sub: Sub | null
  /** The page below that one. */
  below: Sub | null
  /** Pictures that fill the screen, and the one it starts with. */
  looking: { files: Attachment[]; at: number } | null
  sheet: Sheet | null
  selected: string[]
  toast: Toast | null
  update: Update
  /** Where new versions come from while somebody works on the app. */
  computer: Computer | null
}

const START: Settings = {
  theme: 'system',
  right: 'archive',
  left: 'snooze',
  preview: 'short',
  logos: true,
  headings: true,
  pictures: true,
  buzz: true,
  notify: 'important',
  undoSeconds: 6,
  asked: false,
  recent: [],
  hidden: [],
  customs: [],
}

let state: State = {
  settings: START,
  ready: false,
  broken: '',
  accounts: [],
  scope: 0,
  counts: { unread: 0, needs: 0, drafts: 0, junk: 0 },
  tab: 'inbox',
  view: 'inbox',
  sort: 'all',
  rows: null,
  more: false,
  version: 0,
  shelves: null,
  typed: '',
  filters: [],
  query: '',
  found: null,
  open: null,
  trail: [],
  writing: null,
  from: 'main',
  settingsOpen: false,
  sub: null,
  below: null,
  looking: null,
  sheet: null,
  selected: [],
  toast: null,
  update: NO_UPDATE,
  computer: null,
}

const listeners = new Set<() => void>()

export const get = () => state
/** Pages that come and go. While one moves nothing else should happen. */
const MOVES = [
  'open',
  'writing',
  'sub',
  'settingsOpen',
  'tab',
  'view',
  'sort',
  'scope',
  'sheet',
] as const
let calm = 0
export function set(patch: Partial<State>) {
  if (MOVES.some((key) => key in patch && patch[key] !== state[key])) calm = Date.now() + 520
  state = { ...state, ...patch }
  // Whoever closes the page on top without a word about the one below means both.
  if (!state.sub && state.below) state.below = null
  listeners.forEach((one) => one())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useApp = <T>(read: (state: State) => T): T =>
  useSyncExternalStore(
    subscribe,
    () => read(state),
    () => read(state),
  )

/* Settings */

const KEY = 'keni.settings'

export async function loadSettings() {
  try {
    const kept = await AsyncStorage.getItem(KEY)
    if (!kept) return
    const own = JSON.parse(kept) as Partial<Settings>
    // It was only on or off once.
    if (!['off', 'short', 'long'].includes(own.preview ?? '')) delete own.preview
    if (![0, 6, 15, 30].includes(own.undoSeconds ?? -1)) delete own.undoSeconds
    set({ settings: { ...START, ...own } })
    source.wants(state.settings.customs)
  } catch {
    // Without them the app starts with its own.
  }
}

export function tune(patch: Partial<Settings>) {
  set({ settings: { ...state.settings, ...patch } })
  AsyncStorage.setItem(KEY, JSON.stringify(state.settings)).catch(() => {})
}

/* Accounts */

/** Adds it and shows its inbox. An error means that signing in didn’t work. */
export async function addAccount(account: NewAccount) {
  const id = await source.addAccount(account)
  await refresh()
  set({ sub: null, settingsOpen: false, view: 'inbox', tab: 'inbox', sort: 'all' })
  goScope(id)
  say(`${account.email} is added`)
}

/** Accounts and settings from the computer. Each device gets its mail by itself from then on. */
export async function takeOver(handed: Handover) {
  const fresh = await source.adopt(handed)
  const { settings: from } = handed
  const own: Partial<Settings> = {}
  for (const key of ['theme', 'logos', 'headings', 'preview', 'undoSeconds', 'notify'] as const)
    if (typeof from[key] === typeof START[key]) Object.assign(own, { [key]: from[key] })
  if (![0, 6, 15, 30].includes(own.undoSeconds ?? 6)) delete own.undoSeconds
  if (!['important', 'all', 'none'].includes(own.notify ?? 'all')) delete own.notify
  if (from.images === 'ask') own.pictures = false
  // The ones that were made here stay, and get another number when it is taken.
  const customs = customsFrom(from.look)
  const names = new Set(customs.map((one) => one.name))
  const mine = state.settings.customs.filter((one) => !names.has(one.name))
  const top = Math.max(0, ...customs.map((one) => one.id))
  if (customs.length)
    own.customs = [...customs, ...mine.map((one, n) => ({ ...one, id: top + 1 + n }))]
  tune(own)
  source.wants(state.settings.customs)
  await refresh()
  set({ sub: { kind: 'synced', fresh }, settingsOpen: false })
  goView('inbox')
  goScope(0)
}

export async function removeAccount(id: number) {
  const { email } = state.accounts.find((one) => one.id === id) ?? { email: 'The account' }
  await source.removeAccount(id)
  if (state.scope === id) goScope(0)
  else await refresh()
  set({ sub: null })
  say(`${email} is gone from this phone`)
}

/* Reading */

let turn = 0

/** So many mails come at once, and so many more whenever somebody gets close to the end. */
const STEP = 50
let limit = STEP
/** What the lists looked like last time, so they are there at once when somebody comes back. */
const before = new Map<string, { rows: ThreadRow[]; more: boolean }>()
const keyOf = ({ scope, view, sort }: Pick<State, 'scope' | 'view' | 'sort'>) =>
  `${scope} ${view} ${sort}`

/** Takes over the rows that are still the same, so only the others are drawn again. */
function share(before: ThreadRow[] | null | undefined, now: ThreadRow[]) {
  const old = new Map(before?.map((one) => [one.id, one]))
  const rows = now.map((one) => {
    const was = old.get(one.id)
    return was && JSON.stringify(was) === JSON.stringify(one) ? was : one
  })
  return before?.length === rows.length && rows.every((one, n) => one === before[n]) ? before : rows
}

/** Looks at everything that is shown once more. */
export async function refresh() {
  try {
    await readAll()
  } catch (error) {
    set({
      ready: true,
      broken: error instanceof Error ? error.message : 'The mail can’t be opened.',
    })
  }
}

async function readAll() {
  const mine = ++turn
  const { scope, view, sort, query } = state
  const [accounts, { rows, more }, shelves, counts, found] = await Promise.all([
    source.accounts(),
    source.list(scope, view, sort, limit),
    source.shelves(scope),
    source.counts(scope),
    query.trim() ? source.search(scope, query) : null,
  ])
  if (mine !== turn) return
  const { shelves: old } = state
  const now = share(state.rows, rows)
  // Whatever is the same as before stays the very same thing, so nothing that shows it is drawn again.
  const lists = {
    needs: share(old?.needs, shelves.needs),
    waits: share(old?.waits, shelves.waits),
    snoozed: share(old?.snoozed, shelves.snoozed),
    done: share(old?.done, shelves.done),
  }
  const same = !!old && KINDS.every((key) => old[key] === lists[key])
  before.delete(keyOf(state))
  before.set(keyOf(state), { rows: now, more })
  if (before.size > 24) before.delete(before.keys().next().value!)
  set({
    ready: true,
    version: state.version + 1,
    accounts: alike(state.accounts, accounts),
    counts: alike(state.counts, counts),
    rows: now,
    more,
    // Something else may have been asked in the meantime.
    found: state.query === query ? found && share(state.found, found) : state.found,
    shelves: same ? old : lists,
  })
}
const KINDS = ['needs', 'waits', 'snoozed', 'done'] as const
const alike = <T>(before: T, now: T) =>
  JSON.stringify(before) === JSON.stringify(now) ? before : now

let waiting: ReturnType<typeof setTimeout> | undefined
/** How long the last look took. */
let took = 0
/**
 * Something has changed in the mail. While a lot comes in that happens all the time, so there is a pause after
 * every look, longer where looking takes longer, and none while a page moves.
 */
function later() {
  waiting ??= setTimeout(
    () => {
      waiting = undefined
      if (calm > Date.now()) return later()
      const start = Date.now()
      void refresh().finally(() => (took = Date.now() - start))
    },
    Math.max(calm - Date.now(), Math.min(1500, took * 3)),
  )
}

// For trying things out on a test phone. The finished app doesn’t have this.
if (__DEV__ || process.env.EXPO_PUBLIC_TRY)
  Object.assign(globalThis, {
    keni: {
      source,
      get,
      set,
      goScope,
      goView,
      refresh,
      write,
      openRow,
      closeMail,
      closeDraft,
      tune,
    },
  })

source.watch(later)
source.notes(({ text, undo }) => say(text, undo ? { label: 'Undo', run: undo } : {}))

let reaching = false
/** Somebody gets close to the end of the list. What isn’t on the phone yet comes from the provider. */
export async function reach() {
  const { rows, more, scope, view } = state
  if (reaching || !rows || !more) return
  reaching = true
  try {
    if (rows.length < limit - 5) await source.older(scope, view)
    limit += STEP
    await refresh()
  } finally {
    reaching = false
  }
}

/** Says what went wrong, in the words of whoever knows. */
export const fails = (error: unknown) =>
  say(error instanceof Error && error.message ? error.message : 'That didn’t work')

export async function sync() {
  const came = await source.sync(state.scope)
  if (!came) say('No new mail')
}

export function goTab(tab: Tab) {
  set({ tab, selected: [] })
}

/** Opens a mailbox, or only one kind of mail in the inbox. */
export function goView(view: View, sort: Sort = 'all') {
  if (view === state.view && sort === state.sort) return set({ tab: 'inbox', selected: [] })
  limit = STEP
  const known = before.get(keyOf({ scope: state.scope, view, sort }))
  set({
    tab: 'inbox',
    view,
    sort,
    selected: [],
    rows: known?.rows ?? null,
    more: known?.more ?? false,
  })
  void refresh()
}

export function goScope(scope: Scope) {
  if (scope === state.scope) return
  limit = STEP
  // A mailbox of one account isn’t there in another one.
  const own = state.view.startsWith('box:') || state.sort.startsWith('own:')
  const at = own
    ? { view: 'inbox' as const, sort: 'all' as const }
    : { view: state.view, sort: state.sort }
  const known = before.get(keyOf({ scope, ...at }))
  set({
    scope,
    ...at,
    selected: [],
    rows: known?.rows ?? null,
    more: known?.more ?? false,
    shelves: null,
  })
  void refresh()
}

/* Mailboxes */

/** All of them, and whether each one stands in the row above the list. */
export function allBoxes({ accounts, scope }: Pick<State, 'accounts' | 'scope'> = state): Box[] {
  return boxesOf(accounts, scope, state.settings.customs)
}
/** Whether another one is called like that already. */
export const nameTaken = (name: string, id: number) =>
  allBoxes({ accounts: state.accounts, scope: 0 }).some(
    (one) => one.key !== `want:${id}` && one.name.toLowerCase() === name.trim().toLowerCase(),
  )
/** Keeps a mailbox somebody made, and shows it. Without a number it is a new one. */
export function saveCustom(one: Custom) {
  const { customs } = state.settings
  const id = one.id || Math.max(0, ...customs.map((each) => each.id)) + 1
  const next = { ...one, id }
  tune({
    customs: one.id ? customs.map((each) => (each.id === id ? next : each)) : [...customs, next],
  })
  source.wants(state.settings.customs)
  // What it looked like before doesn’t count anymore.
  for (const key of [...before.keys()]) if (key.includes(` want:${id} `)) before.delete(key)
  set({ sub: null, settingsOpen: false })
  if (state.view === `want:${id}`) void refresh()
  else goView(`want:${id}`)
}
export function dropCustom({ id, name }: Custom) {
  if (state.view === `want:${id}`) goView('inbox')
  tune({
    customs: state.settings.customs.filter((one) => one.id !== id),
    hidden: state.settings.hidden.filter((one) => one !== `want:${id}`),
  })
  source.wants(state.settings.customs)
  closeSub()
  say(`${name} is gone, its mails are all still there`)
}
/** Goes back to the page below, if there is one. */
export const closeSub = () => set({ sub: state.below, below: null })
export const showBox = (key: string, on: boolean) =>
  tune({ hidden: [...state.settings.hidden.filter((one) => one !== key), ...(on ? [] : [key])] })

/** Asks for a name and makes a folder with it, at the provider. */
export function askBox(accountId: number) {
  set({
    sheet: {
      kind: 'name',
      title: 'New folder',
      value: '',
      label: 'Name',
      go: async (name) => {
        await source.addBox(accountId, name)
        await refresh()
        say(`${name} is there`)
      },
    },
  })
}
export async function moveTo(ids: string[], box: Box) {
  const undo = await source.move(ids, Number(box.key.slice(4)))
  set({ selected: [] })
  undoable(`Moved to ${box.name}`, undo)
}
/** Asks where they should go. An open mail goes back to its row first. */
export function askMove(ids: string[]) {
  const ids_ = new Set(ids)
  const rows = [
    ...(state.rows ?? []),
    ...(state.found ?? []),
    ...(state.open ? [state.open.row] : []),
  ]
  const owners = new Set(rows.filter((one) => ids_.has(one.id)).map((one) => one.accountId))
  const [owner] = owners
  if (!owner || owners.size > 1) return say('Pick mail of one account only')
  const boxes = boxesOf(state.accounts, owner).filter((one) => one.own && one.view !== 'inbox')
  const go = (box: Box) => {
    if (state.open) closeMail(() => void moveTo(ids, box).catch(fails))
    else void moveTo(ids, box).catch(fails)
  }
  set({
    sheet: {
      kind: 'choose',
      title: 'Move to',
      value: '',
      options: [
        ...boxes.map((one) => ({ value: one.key, text: one.name, icon: one.icon })),
        { value: 'new', text: 'New folder', icon: 'plus' },
      ],
      pick: (key) => {
        const box = boxes.find((one) => one.key === key)
        if (box) return go(box)
        set({
          sheet: {
            kind: 'name',
            title: 'New folder',
            value: '',
            label: 'Name',
            go: async (name) => {
              const id = await source.addBox(owner, name)
              await refresh()
              const made = allBoxes({ ...state, scope: owner }).find(
                (one) => one.key === `box:${id}`,
              )
              if (made) go(made)
            },
          },
        })
      },
    },
  })
}
/** Deletes what is in Trash or Spam, after a question. */
export function askEmpty(view: 'trash' | 'junk') {
  const name = view === 'trash' ? 'Trash' : 'Spam'
  set({
    sheet: {
      kind: 'choose',
      title: `Delete everything in ${name} for good?`,
      value: '',
      options: [
        { value: 'yes', text: 'Delete for good', icon: 'trash', danger: true },
        { value: 'no', text: 'Keep it', icon: 'undo' },
      ],
      pick: (value) =>
        value === 'yes' &&
        void source.empty(state.scope, view).then(() => say(`${name} is empty`), fails),
    },
  })
}

let asked = 0
let soon: ReturnType<typeof setTimeout> | undefined

/** Only looks for mails, everything else stays as it is. What was found before stays until then. */
async function look() {
  clearTimeout(soon)
  const mine = ++asked
  const { typed, filters, scope } = state
  const query = [typed.trim(), ...filters].filter(Boolean).join(' ')
  if (!query) return set({ query, found: null })
  const found = await source.search(scope, query)
  if (mine === asked) set({ query, found: share(state.found, found) })
}

/** Waits for a short pause, or every letter would bring other mails. */
export function type(typed: string) {
  set({ typed })
  clearTimeout(soon)
  if (typed.trim()) soon = setTimeout(() => void look(), 130)
  else void look()
}

/** Searches for this right away. */
export function search(typed: string, filters = state.filters) {
  set({ typed, filters })
  void look()
}

/** Keeps what was searched for, newest first. */
export function keepSearch() {
  const typed = state.typed.trim()
  if (typed.length < 2) return
  tune({ recent: [typed, ...state.settings.recent.filter((one) => one !== typed)].slice(0, 6) })
}

/* Notifications */

/** Whether a new mail is worth a notification. */
const loud = (row: ThreadRow) => {
  const { notify: which } = state.settings
  return which === 'all' || (which === 'important' && (row.category === 'important' || !!row.code))
}

export async function listen() {
  source.arrivals((came) => {
    if (!('id' in came)) return state.settings.notify !== 'none' && void tellMany(came)
    if (loud(came)) void notify(came)
  })
  await startNotifications((tap) => {
    if (tap.kind === 'copy') return void Clipboard.setStringAsync(tap.code)
    if (tap.kind === 'archive') return void act([tap.id], 'archive')
    if (tap.kind === 'reply') return void answerWith(tap.id, tap.text)
    void openFromOutside(tap.id)
  })
  askOnce()
}

/** Our own question comes first, and only once. Android’s comes after a yes. Without mail it would be too early. */
export function askOnce() {
  setTimeout(() => {
    const { settings, sheet, open, sub, accounts } = state
    if (settings.asked || settings.notify === 'none' || !accounts.length) return
    if (!sheet && !open && !sub) set({ sheet: { kind: 'notify' } })
  }, 1400)
}

/** Somebody said yes to us, so now Android asks. A first notification shows that it works. */
export async function allowNotifications() {
  tune({
    asked: true,
    ...(state.settings.notify === 'none' ? { notify: 'important' as const } : {}),
  })
  set({ sheet: null })
  const way = await askAndroid()
  if (way === 'settings') return void openPhoneSettings()
  if (way === 'no') return say('Fine, Keni stays quiet')
  if (way === 'none') return say('That only works on the phone')
  await hello()
}

/** Shows a mail that was tapped on in a notification, whatever is open right now. */
async function openFromOutside(id: string) {
  set({
    tab: 'inbox',
    view: 'inbox',
    sort: 'all',
    sheet: null,
    settingsOpen: false,
    sub: null,
    looking: null,
    selected: [],
  })
  await refresh()
  const row = state.rows?.find((one) => one.id === id)
  if (row) openRow(row)
}

export const copy = (code: string) => Clipboard.setStringAsync(code)

/* Notes at the bottom */

let toasts = 0

export function say(text: string, more: Partial<Omit<Toast, 'id' | 'text'>> = {}) {
  set({ toast: { id: ++toasts, text, ms: more.run ? 5000 : 2600, ...more } })
}
export const hush = (id: number) => {
  if (state.toast?.id === id) set({ toast: null })
}

const undoable = (text: string, undo: Undo) => say(text, { label: 'Undo', run: () => void undo() })

/* Doing things */

const SAYS: Partial<Record<Action, [one: string, many: string]>> = {
  archive: ['Archived', 'archived'],
  trash: ['Moved to Trash', 'moved to Trash'],
  junk: ['Moved to Spam', 'moved to Spam'],
  inbox: ['Moved to Inbox', 'moved to Inbox'],
  done: ['Done', 'done'],
  read: ['Marked as read', 'marked as read'],
  unread: ['Marked as unread', 'marked as unread'],
  trust: ['It’s fine then', 'are fine'],
}

export async function act(ids: string[], action: Action, quiet = false) {
  if (!ids.length) return
  const undo = await source.act(ids, action).catch((error: unknown) => void fails(error))
  if (!undo) return
  const says = SAYS[action]
  if (state.selected.length && !quiet) set({ selected: [] })
  if (says && !quiet) undoable(ids.length > 1 ? `${ids.length} ${says[1]}` : says[0], undo)
}

/** The star changes under the finger. The provider hears about it after that. */
export function star(id: string, on: boolean) {
  const put = (rows: ThreadRow[] | null) =>
    rows?.map((one) => (one.id === id ? { ...one, starred: on } : one)) ?? null
  set({ rows: put(state.rows), found: put(state.found) })
  void act([id], on ? 'star' : 'unstar', true)
}

export async function snooze(ids: string[], until: number) {
  const undo = await source.snooze(ids, until).catch((error: unknown) => void fails(error))
  if (!undo) return
  set({ selected: [] })
  if (until) undoable(`Back ${when(until)}`, undo)
  else say('Back in the inbox')
}

export function toggle(id: string) {
  const { selected } = state
  set({
    selected: selected.includes(id) ? selected.filter((one) => one !== id) : [...selected, id],
  })
}

/* Opening and closing */

let after: (() => void) | null = null

export function openRow(row: ThreadRow) {
  if (row.role === 'drafts') {
    void source.draft(row.id).then((draft) => draft && set({ writing: draft, from: 'list' }), fails)
    return
  }
  const { open, trail } = state
  if (open?.id === row.id) return
  if (state.tab === 'search') keepSearch()
  // Out of another mail it opens on top of that one.
  set({ open: { id: row.id, row }, trail: open ? [...trail, open] : [] })
  // Not while the mail is still opening, that would draw the list again in the middle of it.
  if (row.unread) setTimeout(() => void act([row.id], 'read', true), 520)
}

/** Closes the mail, and does the rest once it is back in its row. */
export function closeMail(then?: () => void) {
  after = then ?? null
  const { trail } = state
  set({ open: trail.at(-1) ?? null, trail: trail.slice(0, -1) })
}
export function mailClosed() {
  const then = after
  after = null
  then?.()
}

/* Writing */

export const blank = (patch: Partial<Draft> = {}): Draft => ({
  id: `d${Date.now()}`,
  accountId: state.scope || state.accounts[0]?.id || 1,
  to: [],
  cc: [],
  bcc: [],
  subject: '',
  text: '',
  signature: '',
  quote: null,
  files: [],
  threadId: '',
  updated: 0,
  leaves: 0,
  ...patch,
})

export const signatureOf = (accountId: number) =>
  state.accounts.find((one) => one.id === accountId)?.signature ?? ''

export function write(patch: Partial<Draft> = {}, from = 'main') {
  const draft = blank(patch)
  set({ writing: { ...draft, signature: signatureOf(draft.accountId) }, from, sheet: null })
}

/** The page to write on grows out of the button with the same name. */
export function answer(thread: Thread, how: 'reply' | 'all' | 'forward' | 'nudge') {
  void source
    .answer(thread, how)
    .then((letter) => set({ writing: blank(letter), from: how, sheet: null }), fails)
}

/** Sends an answer that was typed into a notification. */
async function answerWith(id: string, text: string) {
  const thread = await source.thread(id)
  const mail = thread?.messages.at(-1)
  if (!thread || !mail) return
  await source.send(blank({ ...(await source.answer(thread, 'reply')), text }))
  await source.act([id], 'read')
  say(`Sent to ${nameOf(mail.from)}`)
}

const written = (draft: Draft) =>
  draft.to.length > 0 ||
  draft.files.length > 0 ||
  !!draft.text.trim() ||
  (!!draft.subject && !draft.threadId && !draft.quote)

/** Keeps what was written, unless there is nothing worth keeping. */
export async function closeDraft(draft: Draft, touched: boolean) {
  set({ writing: null })
  if (!touched) return
  if (!written(draft)) return source.drop(draft.id)
  try {
    await source.save(draft)
  } catch (error) {
    return fails(error)
  }
  say('Saved in Drafts', {
    ms: 5000,
    label: 'Delete',
    run: () => void source.drop(draft.id),
  })
}

/** Waits in Drafts and leaves by itself then. */
export async function sendLater(draft: Draft, at: number) {
  set({ writing: null })
  try {
    await source.save({ ...draft, leaves: at })
  } catch (error) {
    return fails(error)
  }
  say(`Leaves ${when(at)}`, {
    label: 'Undo',
    run: () => {
      void source.save({ ...draft, leaves: 0 })
      set({ writing: { ...draft, leaves: 0 } })
    },
  })
}

export async function send(draft: Draft) {
  set({ writing: null })
  // One that should have left later leaves now.
  draft = { ...draft, leaves: 0 }
  const ms = state.settings.undoSeconds * 1000
  const who = draft.to.map(nameOf).join(', ')
  // It stays in Drafts until it is really gone, in case the app closes before that.
  try {
    await source.send(draft, Date.now() + ms)
  } catch (error) {
    return fails(error)
  }
  if (!ms) return say(`Sent to ${who}`)
  say(`Sent to ${who}`, {
    ms,
    label: 'Undo',
    run: () => void source.unsend(draft.id).then(() => set({ writing: draft }), fails),
  })
}

export const quoteLine = ({ from, date }: NonNullable<Draft['quote']>) =>
  `${isToday(date) ? 'Today at' : 'On'} ${long(date)}, ${nameOf(from)} wrote:`

/** Asks when they should come back. An open mail goes back to its row first. */
export function askSnooze(ids: string[], onCancel?: () => void, now?: () => void) {
  set({
    sheet: {
      kind: 'when',
      title: 'Snooze until',
      pick: (at) => {
        if (state.open) closeMail(() => void snooze(ids, at))
        else void snooze(ids, at)
      },
      ...(onCancel ? { onCancel } : {}),
      ...(now ? { now } : {}),
    },
  })
}
