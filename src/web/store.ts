import { useSyncExternalStore } from 'react'
import type {
  Chat,
  LocalInfo,
  Message,
  Account,
  Action,
  Ask,
  Attachment,
  Counts,
  Draft,
  EngineEvent,
  Label,
  License,
  Own,
  Settings,
  Shelves,
  SignIn,
  Sort,
  Sorted,
  Template,
  Thread,
  ThreadPage,
  ThreadRow,
  Undo,
  View,
} from '../shared/types.ts'
import type { TextMenu } from '../main/preload.ts'
import type { ReplyNote } from '../shared/notes.ts'
import type { Rule } from '../shared/rules.ts'
import { NO_UPDATE, type Update } from '../shared/update.ts'
import { openDraft, openServerDraft } from './compose.ts'
import { boxViews, home } from './boxes.ts'
import { alone, bridge, engine, onEngine } from './engine.ts'
import { when } from './format.ts'
import { move, type Way } from './move.ts'

export type Route =
  | { name: 'list' }
  | { name: 'thread'; id: string }
  | { name: 'compose'; draft: Draft; back: Route; note?: ReplyNote; template?: string }
  | { name: 'add' }

export type Toast = {
  id: number
  text: string
  action?: { label: string; run(): void }
  wait?: number
  bad?: boolean
}

export type Panel =
  | 'main'
  | 'more'
  | 'accounts'
  | 'ids'
  | 'license'
  | 'news'
  | 'mail'
  | 'about'
  | `icon:${string}`
  | 'keys'
  | 'boxes'
  | 'folders'
  | 'own'
  | 'folder'
  | 'labels'
  | 'label'
  | `label:${number}`
  | 'rules'
  | 'rule'
  | `rule:${number}`
  | 'templates'
  | `template:${number}`
  | `aliases:${number}`
  | `address:${string}`
  | `away:${number}`
  | 'ai'
  | 'ai-apps'
  | 'ai-models'
  | 'ai-may'
  | 'ai-accounts'
  | `ai-app:${string}`
  | Own
  | `folder:${number}`
  | number

export type News = {
  key: number
  accountId: number
  threadId: string
  title: string
  body: string
  snippet: string
  logo: string
}

export type Spot = HTMLElement | { x: number; y: number }

export type Moving = {
  ids: string[]
  anchor: HTMLElement | { x: number; y: number }
}

export type State = {
  ready: boolean
  fullscreen: boolean
  maximized: boolean
  update: Update
  accounts: Account[]
  accountId: number
  /** One address of the account that is shown like an account of its own. */
  only: string
  view: View
  counts: Counts
  shelves: Shelves | null
  page: ThreadPage
  shown: string
  drafts: Draft[]
  limit: number
  cursor: number
  reveal: number
  selected: ReadonlySet<string>
  route: Route
  thread: Thread | null
  settings: Settings | null
  panel: Panel | null
  /** Where a panel hangs. `entry` is the page that was opened from the ••• menu. */
  spot: { at: Spot; first: Panel; entry?: Panel; back?: (() => void) | undefined } | null
  license: License
  welcome: boolean
  textMenu: TextMenu | null
  news: News[]
  sorted: Sort
  searching: boolean
  before: View
  toast: Toast | null
  asks: Ask[]
  signIns: SignIn[]
  labels: Label[]
  rules: Rule[]
  templates: Template[]
  local: LocalInfo | null
  chat: Chat
  suggesting: string
  moving: Moving | null
  labeling: Moving | null
  palette: boolean
  preview: { files: Attachment[]; at: number } | null
}

const PAGE = 100
const NO_COUNTS: Counts = {
  important: 0,
  news: 0,
  notifications: 0,
  other: 0,
  inbox: 0,
  spam: 0,
  unread: {},
}
const EMPTY: ThreadPage = { rows: [], total: 0, more: false }
export const CATEGORIES: Sorted[] = ['important', 'news', 'notifications', 'other']
const HOME: View = { kind: 'category', category: 'important' }

let state: State = {
  ready: false,
  fullscreen: false,
  maximized: false,
  update: NO_UPDATE,
  accounts: [],
  accountId: 0,
  only: '',
  view: HOME,
  counts: NO_COUNTS,
  shelves: null,
  page: EMPTY,
  shown: '',
  drafts: [],
  limit: PAGE,
  cursor: -1,
  reveal: 0,
  selected: new Set(),
  route: { name: 'list' },
  thread: null,
  settings: null,
  panel: null,
  spot: null,
  license: { state: 'none', needed: false, key: '', since: 0, used: 0, limit: 0 },
  welcome: false,
  textMenu: null,
  news: [],
  sorted: 'newest',
  searching: false,
  before: HOME,
  toast: null,
  moving: null,
  labeling: null,
  palette: false,
  preview: null,
  labels: [],
  rules: [],
  templates: [],
  local: null,
  chat: { lines: [], doing: '', busy: false },
  suggesting: '',
  asks: [],
  signIns: [],
}

let going: Partial<State> | null = null
const listeners = new Set<() => void>()

export const get = () => state

/** How to get from one page to the other, or nothing if it stays the same page. */
function wayTo(was: State, now: State): Way {
  if (!was.ready || was.welcome || now.welcome || !was.settings || !now.settings) return ''
  const [from, to] = [was.route, now.route]
  if (to.name === 'compose' || to.name === 'add') return from.name === to.name ? '' : 'write'
  if (from.name === 'list' && to.name === 'thread') return 'open'
  if (from.name === 'compose' && to.name === 'thread') return 'before'
  if (to.name === 'list' && from.name !== 'list') return 'close'
  if (from.name === 'thread' && to.name === 'thread' && from.id !== to.id)
    return was.page.rows.findIndex((row) => row.id === from.id) > now.cursor ? 'before' : 'next'
  return to.name === 'list' && was.shown && was.shown !== now.shown ? 'box' : ''
}

export function set(patch: Partial<State>) {
  if (patch.route && going) {
    const { route: _, ...rest } = going
    going = rest
  }
  const was = state
  state = { ...state, ...patch }
  const draw = () => listeners.forEach((run) => run())
  const way = wayTo(was, state)
  if (way) move(way, draw)
  else draw()
}

export const subscribe = (run: () => void) => {
  listeners.add(run)
  return () => {
    listeners.delete(run)
  }
}

export function useApp<T>(select: (state: State) => T) {
  return useSyncExternalStore(subscribe, () => select(state))
}

export const useAccount = () => useApp((s) => s.accounts.find((one) => one.id === s.accountId))

export const sameView = (a: View, b: View) => JSON.stringify(a) === JSON.stringify(b)

export const shownFor = (accountId: number, view: View, only = '') =>
  `${accountId} ${only}${view.kind === 'search' ? 'search' : JSON.stringify(view)}`

/** Addresses that Keni Mail made at Cloudflare show up next to the accounts. */
export const extras = (account: Account) => account.aliases.filter((one) => one.by)

type Kept = { page: ThreadPage; counts: Counts; drafts: Draft[] }

const REST = 250
const kept = new Map<string, Kept>()
let round = 0
let ahead: ReturnType<typeof setTimeout> | undefined

const keep = <T>(old: T, next: T) => (JSON.stringify(old) === JSON.stringify(next) ? old : next)

/** Mails that didn’t change stay the same object, so the list only draws the others again. */
function keepPage(old: ThreadPage, next: ThreadPage): ThreadPage {
  const had = new Map(old.rows.map((row) => [row.id, row]))
  const rows = next.rows.map((row) => keep(had.get(row.id) ?? row, row))
  const same = rows.length === old.rows.length && rows.every((row, n) => row === old.rows[n])
  return same && old.total === next.total && old.more === next.more ? old : { ...next, rows }
}

export const isLocked = ({ license }: State) =>
  license.needed && license.state !== 'active' && license.state !== 'trial'

const sorting = () => state.settings?.sort ?? 'newest'

function forget(accountId = 0) {
  clearTimeout(ahead)
  ahead = undefined
  for (const key of kept.keys())
    if (!accountId || key.startsWith(`${accountId} `) || key.startsWith('0 ')) kept.delete(key)
}

function viewsAhead() {
  const { accounts, accountId, only: now } = state
  return [
    ...boxViews().map((view) => ({ id: accountId, only: now, view })),
    ...[...(accounts.length > 1 ? [0] : []), ...accounts.map((one) => one.id)]
      .filter((id) => id !== accountId || now)
      .map((id) => ({ id, only: '', view: home(id) })),
  ].filter(({ id, only, view }) => !kept.has(shownFor(id, view, only)))
}

async function draftsOf(accountId: number, only: string) {
  const drafts = await engine.drafts(accountId)
  return only ? drafts.filter((one) => one.from?.address === only) : drafts
}

function lookAhead() {
  clearTimeout(ahead)
  const mine = setTimeout(async () => {
    if (isLocked(state)) return
    // The numbers are the same for every mailbox of an account.
    const same = new Map<string, Promise<[Counts, Draft[]]>>()
    for (const { id, only, view } of viewsAhead()) {
      const who = `${id} ${only}`
      const both = same.get(who) ?? Promise.all([engine.counts(id, only), draftsOf(id, only)])
      same.set(who, both)
      const [page, [counts, drafts]] = await Promise.all([
        engine.threads(id, view, PAGE, sorting(), only),
        both,
      ])
      if (mine !== ahead) return
      kept.set(shownFor(id, view, only), { page, counts, drafts })
    }
  }, REST)
  ahead = mine
}

type Place = Pick<State, 'route' | 'page' | 'cursor'>

/**
 * The rows before and after the open mail. Reading a mail can take it out of its place, like in
 * a search for unread ones. Then the cursor is on the mail that moved up.
 */
export function around({ route, page, cursor }: Place) {
  const left = route.name === 'thread' && page.rows[cursor]?.id !== route.id
  return { before: cursor - 1, after: Math.max(0, left ? cursor : cursor + 1) }
}

function cursorIn(rows: ThreadRow[], { route, cursor }: Place) {
  const find = (id = '') => (id ? rows.findIndex((row) => row.id === id) : -1)
  if (route.name !== 'thread') {
    const at = find(state.page.rows[cursor]?.id)
    return at >= 0 ? at : Math.min(cursor, rows.length - 1)
  }
  const at = find(route.id)
  const next = find(state.page.rows[around(state).after]?.id)
  const same = state.route.name === 'thread' && state.route.id === route.id
  if (at >= 0 && (!same || next < 0 || at < next)) return at
  return next >= 0 ? next : Math.min(cursor, rows.length)
}

export async function refresh() {
  const { accountId, only, accounts, view, limit, route } = { ...state, ...going }
  if (!accounts.length || isLocked(state)) return
  const mine = ++round
  const sorted = sorting()
  const [counts, page, drafts, thread, shelves] = await Promise.all([
    engine.counts(accountId, only),
    engine.threads(accountId, view, limit, sorted, only),
    draftsOf(accountId, only),
    route.name === 'thread' ? engine.thread(accountId, route.id) : null,
    state.settings?.needsSide && !alone ? engine.shelves(accountId, only) : null,
  ])
  if (mine !== round) return
  const aim = { ...state, ...going }
  if (aim.accountId !== accountId || aim.only !== only) return
  const patch = going
  going = null
  if (view.kind !== 'search') kept.set(shownFor(accountId, view, only), { page, counts, drafts })
  lookAhead()
  const { selected } = state
  const there = new Set(page.rows.map((row) => row.id))
  // What left the list can’t be chosen anymore, or the next action would hit it too.
  const chosen = [...selected].filter((id) => there.has(id))
  set({
    ...(view === state.view && chosen.length < selected.size ? { selected: new Set(chosen) } : {}),
    ...patch,
    counts: keep(state.counts, counts),
    shelves: keep(state.shelves, shelves),
    page: keepPage(state.page, page),
    sorted,
    shown: shownFor(accountId, view, only),
    drafts: keep(state.drafts, drafts),
    cursor: cursorIn(page.rows, aim),
    ...(route.name === 'thread' && aim.route === route && thread
      ? { thread: keep(state.thread, thread) }
      : {}),
  })
}

function travel(patch: Partial<State>) {
  going = { ...going, ...patch }
  const mine = going
  const { accountId, only, view } = { ...state, ...going }
  const known = kept.get(shownFor(accountId, view, only))
  if (known) {
    going = null
    const { page, counts, drafts } = known
    const rows = page.rows.slice(0, PAGE)
    set({
      ...mine,
      page: { ...page, rows, more: page.total > rows.length },
      sorted: sorting(),
      counts,
      drafts,
      shown: shownFor(accountId, view, only),
    })
    return refresh()
  }
  setTimeout(() => {
    if (!going || going !== mine) return
    const next = going
    going = null
    set({
      ...next,
      ...((next.accountId !== undefined && next.accountId !== state.accountId) ||
      (next.only !== undefined && next.only !== state.only)
        ? { page: EMPTY, shown: '', drafts: [] }
        : {}),
    })
  }, 140)
  return refresh()
}

async function loadAccounts() {
  const accounts = await engine.accounts()
  const first = !state.ready
  const wanted = alone ? alone.accountId : first ? (state.settings?.account ?? -1) : state.accountId
  const known = accounts.some((one) => one.id === wanted)
  const still = known || (wanted === 0 && accounts.length > 1)
  const accountId = still ? wanted : (accounts[0]?.id ?? 0)
  const arrived = accounts.length > 0 && !state.accounts.length && state.route.name === 'add'
  const now = accounts.find((one) => one.id === accountId)
  const dropped = !!state.only && !(now && extras(now).some((one) => one.address === state.only))
  set({
    accounts: keep(state.accounts, accounts),
    accountId,
    ...(dropped ? { only: '' } : {}),
    ready: true,
    ...(accounts.length
      ? {}
      : { route: { name: 'add' }, welcome: true, page: EMPTY, shown: '', counts: NO_COUNTS }),
    ...(arrived && !state.welcome ? { route: { name: 'list' } } : {}),
  })
  const { view } = state
  const gone =
    view.kind === 'folder' && !accounts.some((one) => one.folders.some((it) => it.id === view.id))
  const { route, thread } = state
  // The mail of an account that was just removed must not stay on the screen.
  const lost = route.name === 'thread' && !accounts.some((one) => one.id === thread?.accountId)
  if (accounts.length && !alone && (gone || (lost && !first))) goView(home(accountId))
  else if (first || arrived || !still || dropped) void refresh()
}

let toastTimer: ReturnType<typeof setTimeout>
let toastId = 0
export function toast(text: string, action?: Toast['action'], ms = 5000, wait = 0) {
  clearTimeout(toastTimer)
  set({ toast: { id: ++toastId, text, ...(action ? { action } : {}), ...(wait ? { wait } : {}) } })
  toastTimer = setTimeout(() => set({ toast: null }), ms)
}

export const hideToast = () => {
  clearTimeout(toastTimer)
  set({ toast: null })
}

const markBad = () => state.toast && set({ toast: { ...state.toast, bad: true } })

export const fail = (error: unknown) => {
  toast(error instanceof Error ? error.message : 'Something went wrong.')
  markBad()
}

export async function copy(text: string, said: string) {
  try {
    await bridge.copy(text)
    toast(said, undefined, 2500)
  } catch (error) {
    fail(error)
  }
}

const places = new Map<string, number>()
export const placeOf = (shown: string) => places.get(shown) ?? 0
export const keepPlace = (shown: string, top: number) => {
  if (shown) places.set(shown, top)
}

export function goAccount(accountId: number, only = ''): Promise<void> | void {
  if (alone) return
  const view = home(accountId)
  const same = !going && state.accountId === accountId && state.only === only
  if (same && state.route.name === 'list' && !state.searching && sameView(state.view, view)) return
  set({ selected: new Set() })
  if (state.settings && state.settings.account !== accountId)
    void saveSettings({ account: accountId })
  return travel({
    accountId,
    only,
    view,
    limit: PAGE,
    cursor: -1,
    route: { name: 'list' },
    searching: false,
  })
}

export function goView(view: View, searching = view.kind === 'search') {
  if (alone) return
  const changed = !sameView(view, state.view)
  if (view.kind === 'search' && state.view.kind !== 'search') set({ before: state.view })
  if (state.route.name === 'list' || changed)
    places.delete(shownFor(state.accountId, view, state.only))
  if (state.selected.size) set({ selected: new Set() })
  void travel({
    view,
    route: { name: 'list' },
    searching,
    ...(changed ? { limit: PAGE, cursor: -1 } : {}),
  })
}

export function openSearch() {
  if (alone) return
  const { view, before } = state
  set({
    route: { name: 'list' },
    searching: true,
    cursor: -1,
    before: view.kind === 'search' ? before : view,
  })
}

export function closeSearch() {
  const { view, before } = state
  if (view.kind === 'search') goView(before)
  else set({ searching: false })
}

export function goList() {
  if (alone) return bridge.windowDo('close')
  set({ route: { name: 'list' }, thread: null })
  void refresh()
}

export async function openThread(id: string, accountId = state.accountId) {
  const thread = await engine.thread(accountId, id)
  if (!thread) return
  const { only } = state
  const about = (one: Message) =>
    [one.from, ...one.to, ...one.cc].some((who) => who.address.toLowerCase() === only)
  if (
    (state.accountId && thread.accountId !== state.accountId) ||
    (only && !thread.messages.some(about))
  )
    await goAccount(thread.accountId)
  const index = state.page.rows.findIndex((row) => row.id === id)
  set({
    route: { name: 'thread', id },
    thread,
    ...(index >= 0 ? { cursor: index } : {}),
  })
  if (thread.messages.some((one) => one.unread)) void engine.act([id], 'read')
}

export function openRow(index: number) {
  const { page, view } = state
  const row = page.rows[index]
  if (!row) return
  set({ cursor: index })
  if (view.kind === 'role' && view.role === 'drafts') {
    void openServerDraft(row.id)
    return
  }
  void openThread(row.id)
}

export function step(by: 1 | -1) {
  const { route, page, cursor } = state
  if (alone) return
  if (route.name === 'thread') {
    const { before, after } = around(state)
    return openRow(by > 0 ? after : before)
  }
  const next = Math.max(0, Math.min(page.rows.length - 1, cursor + by))
  set({ cursor: next, reveal: state.reveal + 1 })
}

export function targets() {
  const { route, selected, page, cursor } = state
  if (route.name === 'thread') return [route.id]
  if (route.name !== 'list') return []
  if (selected.size) return [...selected]
  const row = page.rows[cursor]
  return row ? [row.id] : []
}

const DONE: Partial<Record<Action, (n: number) => string>> = {
  archive: (n) => (n > 1 ? `${n} archived` : 'Archived'),
  trash: (n) => (n > 1 ? `${n} moved to Trash` : 'Moved to Trash'),
  junk: (n) => (n > 1 ? `${n} moved to Spam` : 'Moved to Spam'),
  inbox: (n) => (n > 1 ? `${n} moved to Inbox` : 'Moved to Inbox'),
  delete: (n) => (n > 1 ? `${n} deleted` : 'Deleted'),
}

let lastUndo: { run(): void; id: number } | null = null
export const canUndo = () => !!lastUndo || state.toast?.action?.label === 'Undo'
/** Takes back whatever came last, with a toast or without one. */
export function undoLast() {
  const { toast: shown } = state
  if (shown?.action?.label === 'Undo' && shown.id > (lastUndo?.id ?? 0)) return shown.action.run()
  const undo = lastUndo
  lastUndo = null
  undo?.run()
}
export const nothingToUndo = () => (lastUndo = null)

/** Remembers how to take something back. Returns the same for the button on its toast. */
function undoWith(run: () => void) {
  const mine = {
    run() {
      if (lastUndo === mine) lastUndo = null
      hideToast()
      run()
    },
    id: ++toastId,
  }
  lastUndo = mine
  return { label: 'Undo', run: mine.run }
}

function leave(ids: string[]) {
  const { route, page, cursor } = state
  const gone = new Set(ids)
  if (route.name !== 'thread' || !gone.has(route.id)) {
    const stays = (row: { id: string }) => !gone.has(row.id)
    const rows = page.rows.filter(stays)
    const above = cursor < 0 ? -1 : page.rows.slice(0, cursor).filter(stays).length
    set({
      page: { ...page, rows, total: page.total - (page.rows.length - rows.length) },
      selected: new Set(),
      cursor: Math.min(above, rows.length - 1),
    })
    return
  }
  const { before, after } = around(state)
  const next = alone ? undefined : (page.rows[after] ?? page.rows[before])
  if (!next || !page.rows.some((row) => row.id === route.id)) return goList()
  void openThread(next.id)
}

const NOTHING: Partial<Record<Action, string>> = {
  archive: 'This isn’t in the inbox, so there is nothing to archive.',
  trash: 'Already in Trash',
  junk: 'Already in Spam',
  inbox: 'Already in the inbox',
}

const inTrash = () =>
  state.route.name === 'thread'
    ? state.thread?.role === 'trash'
    : state.view.kind === 'role' && state.view.role === 'trash'

/** Asks first, because this can’t be undone. */
export function erase(ids = targets()) {
  if (!ids.length) return
  toast(
    ids.length > 1 ? `Delete ${ids.length} mails for good?` : 'Delete this mail for good?',
    {
      label: 'Delete',
      run: () => {
        hideToast()
        void act('delete', ids)
      },
    },
    9000,
  )
}

const back = (undo: Undo) => () => void engine.undo(undo).then(refresh, fail)

export async function act(action: Action, ids = targets(), said = DONE[action]) {
  if (!ids.length) return
  if (action === 'trash' && inTrash()) return erase(ids)
  forget()
  try {
    const undo: Undo = await engine.act(ids, action)
    if (said && action !== 'delete' && !undo.length) {
      toast(NOTHING[action] ?? 'Already there', undefined, 3500)
    } else if (said) {
      leave(ids)
      if (action === 'delete') toast(said(ids.length))
      else toast(said(ids.length), undoWith(back(undo)))
    } else {
      if (undo.length) undoWith(back(undo))
      if (state.selected.size) set({ selected: new Set() })
    }
    await refresh()
  } catch (error) {
    fail(error)
  }
}

export const accountFor = (id = targets()[0] ?? '') =>
  (state.thread?.id === id && state.route.name === 'thread' ? state.thread.accountId : 0) ||
  state.page.rows.find((row) => row.id === id)?.accountId ||
  state.accountId ||
  (state.accounts[0]?.id ?? 0)

/** Opens one mail in a window of its own. */
export function openOwn(id = targets()[0]) {
  if (id && !alone) bridge.ownWindow(accountFor(id), id)
}

export const openPanel = (panel: Panel, at?: Spot | null, back?: () => void) =>
  !alone && set({ panel, spot: at ? { at, first: panel, back } : null })

/** Slides from the ••• menu to one of its pages. */
export const intoPanel = (panel: Panel) =>
  set({ panel, spot: state.spot && { ...state.spot, entry: panel } })

export const moveTo = (ids: string[], folder: { id: number; name: string }) =>
  act(`folder:${folder.id}`, ids, (n) =>
    n > 1 ? `${n} moved to ${folder.name}` : `Moved to ${folder.name}`,
  )

/** Finds the button of an open mail, or the place under the chosen row. */
function hang(selector: string, open: (anchor: Moving['anchor']) => void) {
  const button = document.querySelector<HTMLElement>(selector)
  if (button) return open(button)
  set({ reveal: state.reveal + 1 })
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const line = document.querySelector('.row[data-current] .line')?.getBoundingClientRect()
      open(line ? { x: line.left, y: line.bottom + 2 } : { x: innerWidth / 2 - 130, y: 104 })
    }),
  )
}

export function openMove(anchor?: Moving['anchor'], ids = targets()) {
  if (!ids.length) return
  if (new Set(ids.map(accountFor)).size > 1)
    return toast('These mails are in different accounts. Pick some from one account.')
  if (anchor) return set({ moving: { ids, anchor } })
  hang('[data-move]', (at) => set({ moving: { ids, anchor: at } }))
}

export function openLabel(anchor?: Moving['anchor'], ids = targets()) {
  if (!ids.length) return
  if (anchor) return set({ labeling: { ids, anchor } })
  hang('[data-label]', (at) => set({ labeling: { ids, anchor: at } }))
}

export async function setLabel(label: number, ids = targets()) {
  if (!ids.length) return
  try {
    await putLabel(label, ids)
  } catch (error) {
    fail(error)
  }
}

async function putLabel(label: number, ids: string[]) {
  forget()
  const { thread, page, labels } = state
  const before = ids.map((id) => {
    const row = page.rows.find((one) => one.id === id) ?? (thread?.id === id ? thread : null)
    return [id, row?.label ?? 0] as const
  })
  await engine.setLabel(ids, label)
  if (state.selected.size) set({ selected: new Set() })
  const undo = undoWith(() => {
    forget()
    void Promise.all(before.map(([id, old]) => engine.setLabel([id], old))).then(refresh)
  })
  const name = labels.find((one) => one.id === label)?.name
  toast(name ? `Labeled ${name}` : 'Label removed', undo)
  await refresh()
}

/** Takes mail off “Needs you” without moving it. */
export async function finish(ids = targets()) {
  if (!ids.length) return
  const undo = await engine.finish(ids).catch(fail)
  if (!undo) return
  if (!undo.length) return toast('Nothing was open here', undefined, 2500)
  forget()
  if (state.view.kind === 'needs') leave(ids)
  toast(ids.length > 1 ? `${ids.length} done` : 'Done', undoWith(back(undo)))
  await refresh()
}

/** Waits for an answer until a day. -1 stops waiting. */
/** Takes back that something is done. */
export async function reopen(ids: string[]) {
  forget()
  await engine.reopen(ids).catch(fail)
  await refresh()
}

export async function toggleNeeds() {
  const { accountId, only, settings } = state
  // It comes with its mails, instead of standing there empty for a moment.
  if (!settings?.needsSide) set({ shelves: await engine.shelves(accountId, only) })
  await saveSettings({ needsSide: !settings?.needsSide })
  await refresh()
}

export async function expect(threadId: string, until: number) {
  forget()
  try {
    await engine.expect(threadId, until)
  } catch (error) {
    return fail(error)
  }
  toast(until > 0 ? `Comes back ${when(until)} if nobody answers` : 'Not waiting for an answer')
  if (until < 0 && state.view.kind === 'needs' && state.route.name === 'list') leave([threadId])
  await refresh()
}

/** Marks everything in this mailbox as read. */
export async function readAll() {
  const { accountId, view, only } = state
  try {
    if (!(await engine.readAll(accountId, view, only)))
      toast('Nothing is unread here', undefined, 2500)
    await refresh()
  } catch (error) {
    fail(error)
  }
}

/** Mutes, or takes it back when everything chosen is muted already. */
export async function mute(ids = targets()) {
  if (!ids.length) return
  const { thread, route } = state
  const now =
    route.name === 'thread' && ids.length === 1 && thread?.id === ids[0] && !!thread?.muted
  try {
    await engine.mute(ids, !now)
    if (!now) leave(ids)
    await refresh()
  } catch (error) {
    fail(error)
  }
}

export async function toggleStar(ids = targets()) {
  const starred = (id: string) =>
    state.route.name === 'thread' && state.thread?.id === id
      ? state.thread.starred
      : !!state.page.rows.find((row) => row.id === id)?.starred
  await act(ids.every(starred) ? 'unstar' : 'star', ids)
}

export async function markUnread(ids = targets()) {
  await act('unread', ids)
  if (state.route.name === 'thread') goList()
}

export const anyUnread = (ids = targets()) =>
  state.page.rows.some((row) => row.unread && ids.includes(row.id))

export const toggleRead = (ids = targets()) =>
  state.route.name === 'list' && anyUnread(ids) ? act('read', ids) : markUnread(ids)

export async function snooze(until: number, ids = targets()) {
  if (!ids.length) return
  forget()
  const { thread, page } = state
  const old = ids.map(
    (id) => (thread?.id === id ? thread : page.rows.find((one) => one.id === id))?.snoozed ?? 0,
  )
  const undo = await engine.snooze(ids, until).catch(fail)
  if (!undo) return
  leave(ids)
  if (until > 0) {
    const take = () =>
      void Promise.all(ids.map((id, at) => engine.snooze([id], old[at] ?? 0)))
        .then(() => engine.undo(undo))
        .then(refresh, fail)
    toast(`Back ${when(until)}`, undoWith(take))
  } else toast('Back in the inbox')
  await refresh()
}

let reaching = false
export async function reachEnd() {
  const { page, limit, accountId, view } = state
  if (reaching || !page.more) return
  reaching = true
  try {
    if (page.total <= page.rows.length) await engine.older(accountId, view)
    set({ limit: limit + PAGE })
    await refresh()
  } catch {
    set({ page: { ...state.page, more: false } })
  } finally {
    reaching = false
  }
}

export function toggleSelect(id: string, through = false) {
  const { selected, page, cursor } = state
  const next = new Set(selected)
  const index = page.rows.findIndex((row) => row.id === id)
  if (through && cursor >= 0) {
    const [from, to] = cursor < index ? [cursor, index] : [index, cursor]
    for (const row of page.rows.slice(from, to + 1)) next.add(row.id)
  } else if (next.has(id)) next.delete(id)
  else next.add(id)
  set({ selected: next, cursor: index })
}

export async function saveSettings(patch: Partial<Settings>) {
  if (state.settings) set({ settings: { ...state.settings, ...patch } })
  const settings = await engine.setSettings(patch)
  set({ settings })
  if (patch.theme) bridge.setTheme(settings.theme)
}

export async function sortBy(sort: Sort) {
  forget()
  places.clear()
  if (state.settings) set({ settings: { ...state.settings, sort }, cursor: -1, limit: PAGE })
  await Promise.all([refresh(), saveSettings({ sort })])
}

let newsKey = 0
export const dropNews = (key: number) => set({ news: state.news.filter((one) => one.key !== key) })

function tell(event: Extract<EngineEvent, { type: 'notify' }>) {
  if (!state.settings?.cards || !document.hasFocus()) return
  const { accountId, threadId, title, body, snippet, logo } = event
  if (state.route.name === 'thread' && state.route.id === threadId) return
  const rest = state.news.filter((one) => !threadId || one.threadId !== threadId)
  const note = { key: ++newsKey, accountId, threadId, title, body, snippet, logo }
  set({ news: [...rest, note].slice(-3) })
}

function did({ text, undo, draftId, wait }: Extract<EngineEvent, { type: 'did' }>) {
  const open = () => {
    hideToast()
    void openDraft(draftId)
  }
  if (wait) return toast(text, { label: 'Undo', run: open }, wait, wait)
  if (draftId) return toast(text, { label: 'Open', run: open })
  if (!undo) return toast(text)
  toast(
    text,
    undoWith(() => void engine.undoAi(undo).then(refresh, fail)),
  )
}

const loadLabels = async () => set({ labels: keep(state.labels, await engine.labels()) })
const loadTemplates = async () =>
  set({ templates: keep(state.templates, await engine.templates()) })
const loadRules = async () => set({ rules: keep(state.rules, await engine.rules()) })

const loadAsks = async () => set({ asks: keep(state.asks, await engine.asks()) })

const loadSignIns = async () => set({ signIns: keep(state.signIns, await engine.signIns()) })

async function loadSettings() {
  const settings = keep(state.settings, await engine.settings())
  if (settings && settings.theme !== state.settings?.theme) bridge.setTheme(settings.theme)
  set({ settings })
}

export function answerAsk(ask: Ask, yes: boolean) {
  set({ asks: state.asks.filter((one) => one.id !== ask.id) })
  return engine.answerAsk(ask.id, yes)
}

onEngine((event) => {
  // The main window says what happens. A single mail only keeps itself up to date.
  if (alone && ['did', 'notify', 'asks', 'signins', 'chat'].includes(event.type)) return
  if (event.type === 'did') did(event)
  if (event.type === 'notify') tell(event)
  if (event.type === 'asks') {
    if (event.fresh?.draftId && state.toast?.action?.label === 'Open') hideToast()
    void loadAsks()
  }
  if (event.type === 'signins') void loadSignIns()
  if (event.type === 'settings') void loadSettings()
  if (event.type === 'labels') void loadLabels()
  if (event.type === 'rules') void loadRules()
  if (event.type === 'templates') void loadTemplates()
  if (event.type === 'local') set({ local: event.info })
  if (event.type === 'chat') set({ chat: event.chat })
  if (event.type === 'license') void loadLicense()
  if (event.type === 'accounts') void loadAccounts()
  if (event.type === 'changed') {
    forget(event.accountId)
    void loadAccounts()
    if (!state.accountId || event.accountId === state.accountId) void refresh()
  }
  if (event.type === 'sent') {
    const { route } = state
    // It was only being looked at when its time came.
    if (event.ok && route.name === 'compose' && route.draft.id === event.draftId)
      set({ route: route.back })
    if (event.ok && event.note) toast(event.note, undefined, 20_000)
    else if (event.ok) toast('Sent', undefined, 2500)
    else if (event.later) toast(`${event.error} It goes out by itself later.`, undefined, 8000)
    else {
      toast(
        `Not sent. ${event.error}`,
        {
          label: 'Open',
          run: () => {
            hideToast()
            void openDraft(event.draftId)
          },
        },
        20_000,
      )
      markBad()
    }
    void refresh()
  }
})

let begun = false
const waiting: (() => void)[] = []
/** Runs right away, or once the accounts are there. */
export const onceBegun = (run: () => void) => void (begun ? run() : waiting.push(run))

bridge.onOpenThread((accountId, threadId) =>
  onceBegun(() => (threadId ? void openThread(threadId, accountId) : void goAccount(accountId))),
)
bridge.onFullscreen((fullscreen) => set({ fullscreen }))
bridge.onMaximized((maximized) => set({ maximized }))
bridge.onUpdate((update) => set({ update }))

async function loadLicense() {
  const was = isLocked(state)
  set({ license: keep(state.license, await engine.license()) })
  if (was && !isLocked(state)) await loadAccounts().then(refresh)
  if (!was && isLocked(state))
    set({
      panel: null,
      moving: null,
      textMenu: null,
      toast: null,
      news: [],
      thread: null,
      page: EMPTY,
    })
}

export async function begin() {
  const settings = await engine.settings()
  bridge.setTheme(settings.theme)
  set({ settings })
  await loadLabels()
  set({ view: home() })
  await loadLicense()
  if (alone) {
    await loadAccounts()
    await openThread(alone.threadId, alone.accountId)
    if (!state.thread) bridge.windowDo('close')
    begun = true
    return
  }
  await Promise.all([
    loadAccounts(),
    loadAsks(),
    loadSignIns(),
    loadRules(),
    loadTemplates(),
    engine.editing(''),
  ])
  begun = true
  waiting.splice(0).forEach((run) => run())
  if (state.settings?.ai) {
    set({ chat: await engine.chat() })
    void engine.local().then((local) => set({ local }))
  }
}

if (import.meta.hot) import.meta.hot.accept(() => location.reload())
