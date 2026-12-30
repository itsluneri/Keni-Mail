import * as Clipboard from 'expo-clipboard'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import type { IconName } from '../ui/icons.ts'
import { demoSource } from './demo.ts'
import { isToday, long, when } from './format.ts'
import { mayNotify, notify, startNotifications } from './notify.ts'
import { nameOf, prefixed } from './people.ts'
import type {
  NewAccount,
  Account,
  Action,
  Counts,
  Draft,
  Scope,
  Shelves,
  Sorted,
  Thread,
  ThreadRow,
  Undo,
  View,
} from './types.ts'

/** Swap this line for real mail. */
export const source = demoSource()

/** Which new mail makes itself heard. Codes always do, unless everything is off. */
export type Notify = 'important' | 'all' | 'none'
export type Swipe = 'archive' | 'snooze' | 'read' | 'trash' | 'none'
export type Settings = {
  theme: 'system' | 'light' | 'dark'
  wallpaper: boolean
  right: Swipe
  left: Swipe
  preview: boolean
  buzz: boolean
  notify: Notify
  undoSeconds: number
  recent: string[]
}

export type Tab = 'inbox' | 'needs' | 'search'
export type Option = { value: string; text: string; icon?: IconName; danger?: boolean }
export type Sheet =
  | { kind: 'snooze'; ids: string[]; onCancel?: () => void }
  | {
      kind: 'choose'
      title: string
      options: Option[]
      value: string
      pick: (value: string) => void
    }
  | { kind: 'more'; thread: Thread }

export type Toast = { id: number; text: string; ms: number; label?: string; run?: () => void }

export type State = {
  settings: Settings
  accounts: Account[]
  scope: Scope
  counts: Counts
  tab: Tab
  view: View
  sort: Sorted | 'all' | 'unread'
  rows: ThreadRow[] | null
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
  open: { id: string; row: ThreadRow } | null
  writing: Draft | null
  /** The button the writing page grew out of, or `list` for a draft. */
  from: string
  /** The menu on the left. */
  menu: boolean
  settingsOpen: boolean
  /** A page on top of the settings or the menu. */
  sub: { kind: 'add' } | { kind: 'account'; id: number } | null
  sheet: Sheet | null
  selected: string[]
  toast: Toast | null
}

const START: Settings = {
  theme: 'system',
  wallpaper: false,
  right: 'archive',
  left: 'snooze',
  preview: false,
  buzz: true,
  notify: 'important',
  undoSeconds: 5,
  recent: [],
}

let state: State = {
  settings: START,
  accounts: [],
  scope: 0,
  counts: { unread: 0, needs: 0, drafts: 0, junk: 0 },
  tab: 'inbox',
  view: 'inbox',
  sort: 'all',
  rows: null,
  version: 0,
  shelves: null,
  typed: '',
  filters: [],
  query: '',
  found: null,
  open: null,
  writing: null,
  from: 'main',
  menu: false,
  settingsOpen: false,
  sub: null,
  sheet: null,
  selected: [],
  toast: null,
}

const listeners = new Set<() => void>()

export const get = () => state
export function set(patch: Partial<State>) {
  state = { ...state, ...patch }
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
    if (kept) set({ settings: { ...START, ...(JSON.parse(kept) as Partial<Settings>) } })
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

/** Takes over the rows that are still the same, so only the others are drawn again. */
function share(before: ThreadRow[] | null | undefined, now: ThreadRow[]) {
  const old = new Map(before?.map((one) => [one.id, one]))
  const rows = now.map((one) => {
    const was = old.get(one.id)
    return was && JSON.stringify(was) === JSON.stringify(one) ? was : one
  })
  return before?.length === rows.length && rows.every((one, n) => one === before[n]) ? before : rows
}

export async function refresh() {
  const mine = ++turn
  const { scope, view, query } = state
  const [accounts, rows, shelves, counts, found] = await Promise.all([
    source.accounts(),
    source.list(scope, view),
    source.shelves(scope),
    source.counts(scope),
    query.trim() ? source.search(scope, query) : null,
  ])
  if (mine !== turn) return
  const { shelves: old } = state
  set({
    version: state.version + 1,
    accounts,
    counts,
    rows: share(state.rows, rows),
    // Something else may have been asked in the meantime.
    found: state.query === query ? found && share(state.found, found) : state.found,
    shelves: {
      needs: share(old?.needs, shelves.needs),
      waits: share(old?.waits, shelves.waits),
      snoozed: share(old?.snoozed, shelves.snoozed),
      done: share(old?.done, shelves.done),
    },
  })
}

source.watch(() => void refresh())

export async function sync() {
  const came = await source.sync(state.scope)
  if (!came) say('No new mail')
}

export function goTab(tab: Tab) {
  set({ tab, selected: [] })
}

export function goView(view: View) {
  set({
    tab: 'inbox',
    view,
    sort: 'all',
    selected: [],
    menu: false,
    ...(view === state.view ? {} : { rows: null }),
  })
  void refresh()
}

export function goScope(scope: Scope) {
  set({ scope, selected: [], menu: false })
  void refresh()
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
  source.arrivals((row) => {
    if (loud(row)) void notify(row)
  })
  await startNotifications((tap) => {
    if (tap.kind === 'copy') return void Clipboard.setStringAsync(tap.code)
    if (tap.kind === 'archive') return void act([tap.id], 'archive')
    if (tap.kind === 'reply') return void answerWith(tap.id, tap.text)
    void openFromOutside(tap.id)
  })
  if (state.settings.notify !== 'none') void mayNotify()
}

/** Shows a mail that was tapped on in a notification, whatever is open right now. */
async function openFromOutside(id: string) {
  set({
    tab: 'inbox',
    view: 'inbox',
    sort: 'all',
    sheet: null,
    menu: false,
    settingsOpen: false,
    sub: null,
    selected: [],
  })
  await refresh()
  const row = state.rows?.find((one) => one.id === id)
  if (row) openRow(row)
}

/** Sends a made-up code, with enough time to leave the app first. */
export async function tryNotification() {
  if (!(await mayNotify())) return say('Android doesn’t allow notifications for this app')
  const row = await source.rehearse()
  const shown = await notify(row, 5)
  say(shown ? 'Comes in 5 seconds, you can leave the app' : 'That didn’t work')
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
}

export async function act(ids: string[], action: Action, quiet = false) {
  if (!ids.length) return
  const undo = await source.act(ids, action)
  const says = SAYS[action]
  if (state.selected.length && !quiet) set({ selected: [] })
  if (says && !quiet) undoable(ids.length > 1 ? `${ids.length} ${says[1]}` : says[0], undo)
}

export async function snooze(ids: string[], until: number) {
  const undo = await source.snooze(ids, until)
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
    void source.draft(row.id).then((draft) => draft && set({ writing: draft, from: 'list' }))
    return
  }
  if (state.tab === 'search') keepSearch()
  set({ open: { id: row.id, row } })
  // Not while the mail is still opening, that would draw the list again in the middle of it.
  if (row.unread) setTimeout(() => void act([row.id], 'read', true), 520)
}

/** Closes the mail, and does the rest once it is back in its row. */
export function closeMail(then?: () => void) {
  after = then ?? null
  set({ open: null })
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
  ...patch,
})

export const signatureOf = (accountId: number) =>
  state.accounts.find((one) => one.id === accountId)?.signature ?? ''

export function write(patch: Partial<Draft> = {}, from = 'main') {
  const draft = blank(patch)
  set({ writing: { ...draft, signature: signatureOf(draft.accountId) }, from, sheet: null })
}

export function answer(thread: Thread, how: 'reply' | 'all' | 'forward' | 'nudge', from = 'reply') {
  const { messages, accountId } = thread
  const mail = messages[messages.length - 1]
  if (!mail) return
  const own = new Set(state.accounts.map((one) => one.email))
  const to = mail.mine ? mail.to : [mail.from]
  const others = [...mail.to, ...mail.cc].filter(
    (one) => !own.has(one.address) && !to.some((each) => each.address === one.address),
  )
  const first = to[0]?.name.split(' ')[0]
  const letter: Partial<Draft> = {
    accountId,
    to: how === 'forward' ? [] : to,
    cc: how === 'all' ? others : [],
    subject: prefixed(how === 'forward' ? 'Fwd' : 'Re', thread.subject),
    threadId: how === 'forward' ? '' : thread.id,
    quote: { from: mail.from, date: mail.date, text: mail.text },
    ...(how === 'nudge'
      ? {
          text: `Hi${first ? ` ${first}` : ''},\n\njust checking in on this one. Did you get a chance to look at it?`,
        }
      : {}),
  }
  write(letter, from)
}

/** Sends an answer that was typed into a notification. */
async function answerWith(id: string, text: string) {
  const thread = await source.thread(id)
  const mail = thread?.messages.at(-1)
  if (!thread || !mail) return
  await source.send(
    blank({
      accountId: thread.accountId,
      to: mail.mine ? mail.to : [mail.from],
      subject: prefixed('Re', thread.subject),
      threadId: id,
      text,
    }),
  )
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
  await source.save(draft)
  say('Saved in Drafts', {
    ms: 5000,
    label: 'Delete',
    run: () => void source.drop(draft.id),
  })
}

export async function send(draft: Draft) {
  set({ writing: null })
  const ms = state.settings.undoSeconds * 1000
  // It stays in Drafts until it is really gone, in case the app closes before that.
  await source.save(draft)
  const timer = setTimeout(() => void source.send(draft), ms)
  say(`Sent to ${draft.to.map(nameOf).join(', ')}`, {
    ms,
    label: 'Undo',
    run: () => {
      clearTimeout(timer)
      set({ writing: draft })
    },
  })
}

export const quoteLine = ({ from, date }: NonNullable<Draft['quote']>) =>
  `${isToday(date) ? 'Today at' : 'On'} ${long(date)}, ${nameOf(from)} wrote:`
