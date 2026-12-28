import { useSyncExternalStore } from 'react'
import type {
  Chat,
  LocalInfo,
  Account,
  Action,
  Ask,
  Counts,
  Draft,
  EngineEvent,
  Label,
  License,
  Own,
  Settings,
  Sort,
  Sorted,
  Thread,
  ThreadPage,
  Undo,
  View,
} from '../shared/types.ts'
import type { TextMenu } from '../main/preload.ts'
import type { ReplyNote } from '../shared/notes.ts'
import { NO_UPDATE, type Update } from '../shared/update.ts'
import { openDraft, openServerDraft } from './compose.ts'
import { boxViews, home } from './boxes.ts'
import { bridge, engine, onEngine } from './engine.ts'
import { when } from './format.ts'

export type Route =
  | { name: 'list' }
  | { name: 'thread'; id: string }
  | { name: 'compose'; draft: Draft; back: Route; note?: ReplyNote }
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
  | 'ids'
  | 'license'
  | 'list'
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
  | 'ai'
  | 'ai-apps'
  | 'ai-models'
  | 'ai-may'
  | 'ai-accounts'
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
  align?: 'start' | 'end'
}

export type State = {
  ready: boolean
  fullscreen: boolean
  maximized: boolean
  update: Update
  accounts: Account[]
  accountId: number
  view: View
  counts: Counts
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
  labels: Label[]
  local: LocalInfo | null
  chat: Chat
  suggesting: string
  moving: Moving | null
  labeling: Moving | null
  palette: boolean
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
  view: HOME,
  counts: NO_COUNTS,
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
  labels: [],
  local: null,
  chat: { lines: [], doing: '', busy: false },
  suggesting: '',
  asks: [],
}

let going: Partial<State> | null = null
const listeners = new Set<() => void>()

export const get = () => state

export function set(patch: Partial<State>) {
  if (patch.route && going) {
    const { route: _, ...rest } = going
    going = rest
  }
  state = { ...state, ...patch }
  listeners.forEach((run) => run())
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

export const shownFor = (accountId: number, view: View) =>
  `${accountId} ${view.kind === 'search' ? 'search' : JSON.stringify(view)}`

type Kept = { page: ThreadPage; counts: Counts; drafts: Draft[] }

const REST = 250
const kept = new Map<string, Kept>()
let round = 0
let ahead: ReturnType<typeof setTimeout> | undefined

const keep = <T>(old: T, next: T) => (JSON.stringify(old) === JSON.stringify(next) ? old : next)

export const isLocked = ({ license }: State) => license.needed && license.state !== 'active'

const sorting = () => state.settings?.sort ?? 'newest'

function forget(accountId = 0) {
  clearTimeout(ahead)
  ahead = undefined
  for (const key of kept.keys())
    if (!accountId || key.startsWith(`${accountId} `) || key.startsWith('0 ')) kept.delete(key)
}

function viewsAhead() {
  const { accounts, accountId } = state
  return [
    ...boxViews().map((view) => ({ id: accountId, view })),
    ...[...(accounts.length > 1 ? [0] : []), ...accounts.map((one) => one.id)]
      .filter((id) => id !== accountId)
      .map((id) => ({ id, view: home(id) })),
  ].filter(({ id, view }) => !kept.has(shownFor(id, view)))
}

function lookAhead() {
  clearTimeout(ahead)
  const mine = setTimeout(async () => {
    if (isLocked(state)) return
    for (const { id, view } of viewsAhead()) {
      const [page, counts, drafts] = await Promise.all([
        engine.threads(id, view, PAGE, sorting()),
        engine.counts(id),
        engine.drafts(id),
      ])
      if (mine !== ahead) return
      kept.set(shownFor(id, view), { page, counts, drafts })
    }
  }, REST)
  ahead = mine
}

export async function refresh() {
  const { accountId, accounts, view, limit, route } = { ...state, ...going }
  if (!accounts.length || isLocked(state)) return
  const mine = ++round
  const sorted = sorting()
  const [counts, page, drafts, thread] = await Promise.all([
    engine.counts(accountId),
    engine.threads(accountId, view, limit, sorted),
    engine.drafts(accountId),
    route.name === 'thread' ? engine.thread(accountId, route.id) : null,
  ])
  if (mine !== round) return
  const aim = { ...state, ...going }
  if (aim.accountId !== accountId) return
  const patch = going
  going = null
  if (view.kind !== 'search') kept.set(shownFor(accountId, view), { page, counts, drafts })
  lookAhead()
  const here = aim.route.name === 'thread' ? aim.route.id : state.page.rows[aim.cursor]?.id
  const at = here ? page.rows.findIndex((row) => row.id === here) : -1
  set({
    ...patch,
    counts: keep(state.counts, counts),
    page: keep(state.page, page),
    sorted,
    shown: shownFor(accountId, view),
    drafts: keep(state.drafts, drafts),
    cursor: at >= 0 ? at : Math.min(aim.cursor, page.rows.length - 1),
    ...(route.name === 'thread' && aim.route === route && thread
      ? { thread: keep(state.thread, thread) }
      : {}),
  })
}

function travel(patch: Partial<State>) {
  going = { ...going, ...patch }
  const mine = going
  const { accountId, view } = { ...state, ...going }
  const known = kept.get(shownFor(accountId, view))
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
      shown: shownFor(accountId, view),
    })
    return refresh()
  }
  setTimeout(() => {
    if (!going || going !== mine) return
    const next = going
    going = null
    set({
      ...next,
      ...(next.accountId !== undefined && next.accountId !== state.accountId
        ? { page: EMPTY, shown: '', drafts: [] }
        : {}),
    })
  }, 140)
  return refresh()
}

async function loadAccounts() {
  const accounts = await engine.accounts()
  const first = !state.ready
  const wanted = first ? (state.settings?.account ?? -1) : state.accountId
  const known = accounts.some((one) => one.id === wanted)
  const still = known || (wanted === 0 && accounts.length > 1)
  const accountId = still ? wanted : (accounts[0]?.id ?? 0)
  const arrived = accounts.length > 0 && !state.accounts.length && state.route.name === 'add'
  set({
    accounts: keep(state.accounts, accounts),
    accountId,
    ready: true,
    ...(accounts.length
      ? {}
      : { route: { name: 'add' }, welcome: true, page: EMPTY, shown: '', counts: NO_COUNTS }),
    ...(arrived && !state.welcome ? { route: { name: 'list' } } : {}),
  })
  const { view } = state
  const gone =
    view.kind === 'folder' && !accounts.some((one) => one.folders.some((it) => it.id === view.id))
  if (gone) goView(home(accountId))
  else if (first || arrived || !still) void refresh()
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

export function goAccount(accountId: number): Promise<void> | void {
  const view = home(accountId)
  const same = !going && state.accountId === accountId
  if (same && state.route.name === 'list' && !state.searching && sameView(state.view, view)) return
  set({ selected: new Set() })
  if (state.settings && state.settings.account !== accountId)
    void saveSettings({ account: accountId })
  return travel({
    accountId,
    view,
    limit: PAGE,
    cursor: -1,
    route: { name: 'list' },
    searching: false,
  })
}

export function goView(view: View, searching = view.kind === 'search') {
  const changed = !sameView(view, state.view)
  if (state.route.name === 'list' || changed) places.delete(shownFor(state.accountId, view))
  if (state.selected.size) set({ selected: new Set() })
  void travel({
    view,
    route: { name: 'list' },
    searching,
    ...(changed ? { limit: PAGE, cursor: -1 } : {}),
  })
}

export function openSearch() {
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
  set({ route: { name: 'list' }, thread: null })
  void refresh()
}

export async function openThread(id: string, accountId = state.accountId) {
  const thread = await engine.thread(accountId, id)
  if (!thread) return
  if (state.accountId && thread.accountId !== state.accountId) await goAccount(thread.accountId)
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

export function step(by: number) {
  const { route, page, cursor } = state
  const next = Math.max(0, Math.min(page.rows.length - 1, cursor + by))
  if (route.name === 'thread') {
    if (next !== cursor) openRow(next)
  } else set({ cursor: next, reveal: state.reveal + 1 })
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

let lastUndo: (() => void) | null = null
export const canUndo = () => !!lastUndo || state.toast?.action?.label === 'Undo'
export function undoLast() {
  const { toast: note } = state
  const undo = lastUndo
  lastUndo = null
  if (undo) undo()
  else if (note?.action?.label === 'Undo') note.action.run()
}

function leave(ids: string[]) {
  const { route, page, cursor } = state
  if (route.name !== 'thread') {
    const gone = new Set(ids)
    const rows = page.rows.filter((row) => !gone.has(row.id))
    set({
      page: { ...page, rows, total: page.total - (page.rows.length - rows.length) },
      selected: new Set(),
      cursor: Math.min(cursor, rows.length - 1),
    })
    return
  }
  const next = page.rows[cursor + 1] ?? page.rows[cursor - 1]
  if (!next || !page.rows.some((row) => row.id === route.id)) return goList()
  void openThread(next.id)
}

export async function act(action: Action, ids = targets(), said = DONE[action]) {
  if (!ids.length) return
  forget()
  try {
    const undo: Undo = await engine.act(ids, action)
    if (said) {
      leave(ids)
      if (action === 'delete') toast(said(ids.length))
      else {
        lastUndo = () => {
          hideToast()
          void engine.undo(undo).then(refresh)
        }
        toast(said(ids.length), { label: 'Undo', run: undoLast })
      }
    } else if (state.selected.size) set({ selected: new Set() })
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

export const openPanel = (panel: Panel, at?: Spot | null, back?: () => void) =>
  set({ panel, spot: at ? { at, first: panel, back } : null })

/** Slides from the ••• menu to one of its pages. */
export const intoPanel = (panel: Panel) =>
  set({ panel, spot: state.spot && { ...state.spot, entry: panel } })

export const moveTo = (ids: string[], folder: { id: number; name: string }) =>
  act(`folder:${folder.id}`, ids, (n) =>
    n > 1 ? `${n} moved to ${folder.name}` : `Moved to ${folder.name}`,
  )

/** Finds the button of an open mail, or the place under the chosen row. */
function hang(selector: string, open: (at: Pick<Moving, 'anchor' | 'align'>) => void) {
  const button = document.querySelector<HTMLElement>(selector)
  if (button) return open({ anchor: button, align: 'end' })
  set({ reveal: state.reveal + 1 })
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const line = document.querySelector('.row[data-current] .line')?.getBoundingClientRect()
      const at = line ? { x: line.left, y: line.bottom + 2 } : { x: innerWidth / 2 - 130, y: 104 }
      open({ anchor: at })
    }),
  )
}

export function openMove(
  anchor?: Moving['anchor'],
  ids = targets(),
  align: Moving['align'] = 'start',
) {
  if (!ids.length) return
  if (new Set(ids.map(accountFor)).size > 1)
    return toast('These mails are in different accounts. Pick some from one account.')
  if (anchor) return set({ moving: { ids, anchor, align } })
  hang('[data-move]', (at) => set({ moving: { ids, ...at } }))
}

export function openLabel(
  anchor?: Moving['anchor'],
  ids = targets(),
  align: Moving['align'] = 'start',
) {
  if (!ids.length) return
  if (anchor) return set({ labeling: { ids, anchor, align } })
  hang('[data-label]', (at) => set({ labeling: { ids, ...at } }))
}

export async function setLabel(label: number, ids = targets()) {
  if (!ids.length) return
  forget()
  const { thread, page, labels } = state
  const before = ids.map((id) => {
    const row = page.rows.find((one) => one.id === id) ?? (thread?.id === id ? thread : null)
    return [id, row?.label ?? 0] as const
  })
  await engine.setLabel(ids, label)
  if (state.selected.size) set({ selected: new Set() })
  lastUndo = () => {
    hideToast()
    forget()
    void Promise.all(before.map(([id, old]) => engine.setLabel([id], old))).then(refresh)
  }
  const name = labels.find((one) => one.id === label)?.name
  toast(name ? `Labeled ${name}` : 'Label removed', { label: 'Undo', run: undoLast })
  await refresh()
}

/** Takes mail off “Needs you” without moving it. */
export async function finish(ids = targets()) {
  if (!ids.length) return
  const undo = await engine.finish(ids)
  if (!undo.length) return toast('Nothing was open here', undefined, 2500)
  forget()
  if (state.view.kind === 'needs') leave(ids)
  lastUndo = () => {
    hideToast()
    void engine.undo(undo).then(refresh)
  }
  toast(ids.length > 1 ? `${ids.length} done` : 'Done', { label: 'Undo', run: undoLast })
  await refresh()
}

/** Waits for an answer until a day. -1 stops waiting. */
export async function expect(threadId: string, until: number) {
  forget()
  await engine.expect(threadId, until)
  toast(until > 0 ? `Comes back ${when(until)} if nobody answers` : 'Not waiting for an answer')
  if (until < 0 && state.view.kind === 'needs' && state.route.name === 'list') leave([threadId])
  await refresh()
}

export async function toggleStar(ids = targets()) {
  const starred = (id: string) =>
    state.thread?.id === id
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
  await engine.snooze(ids, until)
  leave(ids)
  if (until > 0) {
    lastUndo = () => {
      hideToast()
      void engine.snooze(ids, 0).then(refresh)
    }
    toast(`Back ${when(until)}`, { label: 'Undo', run: undoLast })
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
  if (wait) return toast(text, { label: 'Undo', run: open }, wait + 4000, wait)
  if (draftId) return toast(text, { label: 'Open', run: open })
  if (!undo) return toast(text)
  lastUndo = () => {
    hideToast()
    void engine.undoAi(undo).then(refresh)
  }
  toast(text, { label: 'Undo', run: undoLast })
}

const loadLabels = async () => set({ labels: keep(state.labels, await engine.labels()) })

const loadAsks = async () => set({ asks: keep(state.asks, await engine.asks()) })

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
  if (event.type === 'did') did(event)
  if (event.type === 'notify') tell(event)
  if (event.type === 'asks') {
    if (event.fresh?.draftId && state.toast?.action?.label === 'Open') hideToast()
    void loadAsks()
  }
  if (event.type === 'settings') void loadSettings()
  if (event.type === 'labels') void loadLabels()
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
    if (event.ok) toast('Sent', undefined, 2500)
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

bridge.onOpenThread((accountId, threadId) =>
  threadId ? void openThread(threadId, accountId) : void goAccount(accountId),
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
  await Promise.all([loadAccounts(), loadAsks(), engine.editing('')])
  if (state.settings?.ai) {
    set({ chat: await engine.chat() })
    void engine.local().then((local) => set({ local }))
  }
}

if (import.meta.hot) import.meta.hot.accept(() => location.reload())
