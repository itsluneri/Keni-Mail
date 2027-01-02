/**
 * Stands in for everything behind the page, so the look can be worked on in any browser. The mails
 * are made up and nothing is ever sent. A reload brings all of them back.
 */
import type { Bridge } from '../src/main/preload.ts'
import { siteOf } from '../src/shared/domain.ts'
import { folderKey } from '../src/shared/folders.ts'
import type { InviteCard } from '../src/shared/types.ts'
import { MODELS } from '../src/shared/models.ts'
import type { Rule } from '../src/shared/rules.ts'
import { readQuery } from '../src/shared/search.ts'
import type {
  Account,
  Address,
  Category,
  Chat,
  Counts,
  Draft,
  EngineApi,
  EngineEvent,
  Label,
  LocalInfo,
  Request,
  Settings,
  Sort,
  Subscription,
  Task,
  Template,
  Thread,
  ThreadRow,
  View,
} from '../src/shared/types.ts'
import { setLook } from './look.ts'

type Talk = { row: ThreadRow; thread: Thread }
type Recorded = {
  at: number
  settings: Settings
  accounts: Account[]
  labels: Label[]
  rules: Rule[]
  templates: Template[]
  subscriptions: Subscription[]
  people: Address[]
  logos: Record<string, string>
  invites: Record<string, InviteCard>
  inline: Record<string, Record<string, string>>
  files: Record<string, { data: string | null; text: string; cut: boolean }>
  sent: ThreadRow[]
  mails: Talk[]
}

const raw = await (await fetch(new URL('./mails.json', import.meta.url))).text()
const since = Date.now() - (JSON.parse(raw) as Recorded).at
/** What was written today stays from today, whenever this is opened. */
const data = JSON.parse(raw, (_, value: unknown) =>
  typeof value === 'number' && value > 1.5e12 && value < 2.5e12 ? value + since : value,
) as Recorded

const KEPT = 'keni design settings'
const settings: Settings = {
  ...data.settings,
  theme: 'dark',
  layout: 'top',
  preview: 'off',
  beside: 'hover',
  ai: true,
  aiSide: false,
  needsSide: false,
  account: 1,
  ...(JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Partial<Settings>),
}
const { accounts, labels, rules, templates, subscriptions, invites } = data
const talks = new Map(data.mails.map((one) => [one.row.id, one]))
const sent = new Map(data.sent.map((row) => [row.id, row]))
const drafts = new Map<string, Draft>()
/** What was ticked off, with what was open in it. */
const closed = new Map<string, Task>()
const chat: Chat = { lines: [], doing: '', busy: false }
let last = 1000

for (const { row, thread } of talks.values()) {
  const site = siteOf(row.address.split('@')[1] ?? '')
  row.logo = data.logos[site] ? site : ''
  for (const one of thread.messages) {
    const from = siteOf(one.from.address.split('@')[1] ?? '')
    one.logo = data.logos[from] ? from : ''
  }
}

let port: MessagePort | undefined
const emit = (event: EngineEvent) => port?.postMessage({ event })
const changed = (accountId = 0) => setTimeout(() => emit({ type: 'changed', accountId }))

const inbox = ({ thread }: Talk) => thread.role === 'inbox' && !thread.snoozed
const gone = ({ thread }: Talk) => thread.role === 'trash' || thread.role === 'junk'
const open = (one: Talk) => !!one.thread.task && one.thread.task.kind !== 'wait' && !gone(one)
const withTask = ({ row, thread }: Talk, task = thread.task): ThreadRow => ({ ...row, task })

function matches({ row, thread }: Talk, query: string) {
  const ask = readQuery(query)
  const has = (text: string, part: string) => text.toLowerCase().includes(part.toLowerCase())
  const from = `${row.sender} ${row.address}`
  const to = thread.messages.flatMap((one) => [...one.to, ...one.cc]).map((one) => one.address)
  const all = `${from} ${row.subject} ${thread.messages.map((one) => one.text || one.snippet)}`
  return (
    ask.words.every((word) => has(all, word)) &&
    ask.from.every((one) => has(from, one)) &&
    ask.to.every((one) => has(to.join(' '), one)) &&
    ask.subject.every((one) => has(row.subject, one)) &&
    (!ask.files || row.attachments) &&
    (!ask.unread || row.unread) &&
    (!ask.starred || row.starred) &&
    (!ask.after || row.date >= ask.after) &&
    (!ask.before || row.date < ask.before)
  )
}

function shows(one: Talk, view: View): boolean {
  const { row, thread } = one
  switch (view.kind) {
    case 'category':
      return inbox(one) && row.category === view.category
    case 'role':
      if (view.role === 'inbox') return inbox(one)
      return view.role === 'sent' ? sent.has(row.id) : thread.role === view.role
    case 'folder':
      return thread.folder === view.id
    case 'starred':
      return row.starred && !gone(one)
    case 'snoozed':
      return thread.snoozed > Date.now()
    case 'needs':
      return open(one)
    case 'label':
      return row.label === view.id && !gone(one)
    case 'search':
      return !gone(one) && matches(one, view.query)
    case 'lists':
    case 'custom':
      return false
  }
}

const of = (accountId: number) =>
  [...talks.values()].filter(({ row }) => !accountId || row.accountId === accountId)

const ORDER: Record<Sort, (a: ThreadRow, b: ThreadRow) => number> = {
  newest: () => 0,
  oldest: (a, b) => a.date - b.date,
  unread: (a, b) => Number(b.unread) - Number(a.unread),
  starred: (a, b) => Number(b.starred) - Number(a.starred),
  files: (a, b) => Number(b.attachments) - Number(a.attachments),
  sender: (a, b) => a.sender.localeCompare(b.sender),
  subject: (a, b) => a.subject.localeCompare(b.subject),
}

function rowsOf(accountId: number, view: View, sort: Sort = 'newest') {
  const found = of(accountId).filter((one) => shows(one, view))
  const late = (a: ThreadRow, b: ThreadRow) => b.date - a.date
  if (view.kind === 'needs')
    return found
      .map((one) => withTask(one))
      .sort(late)
      .sort((a, b) => Number(b.task?.high) - Number(a.task?.high))
  const role = view.kind === 'role' ? view.role : ''
  return found
    .map(({ row }) => (role === 'sent' ? (sent.get(row.id) ?? row) : row))
    .sort(late)
    .sort(ORDER[sort])
}

function counts(accountId: number) {
  const all = (view: View) => rowsOf(accountId, view)
  const fresh = (view: View) => all(view).filter((one) => one.unread).length
  const category = (one: Category): View => ({ kind: 'category', category: one })
  const out = { unread: {} } as Counts
  const own = accounts.filter((one) => !accountId || one.id === accountId)
  const groups = own.flatMap((one) => one.groups.map(({ id }) => `own:${id}` as const))
  for (const one of ['important', 'news', 'notifications', 'other', ...groups] as Category[]) {
    out[one] = all(category(one)).length
    out.unread[one] = fresh(category(one))
  }
  out.inbox = all({ kind: 'role', role: 'inbox' }).length
  out.spam = all({ kind: 'role', role: 'junk' }).length
  Object.assign(out.unread, {
    inbox: fresh({ kind: 'role', role: 'inbox' }),
    junk: out.spam,
    starred: all({ kind: 'starred' }).length,
    snoozed: all({ kind: 'snoozed' }).length,
    needs: all({ kind: 'needs' }).length,
  })
  for (const { id, folders } of own)
    for (const one of folders)
      if (!one.role) out.unread[folderKey(id, one.path)] = fresh({ kind: 'folder', id: one.id })
  return out
}

/** Changes some conversations and remembers how they were. */
const before = new Map<number, string>()
function change(ids: string[], how: (one: Talk) => boolean | void) {
  const list = ids.flatMap((id) => talks.get(id) ?? [])
  const was = JSON.stringify(list)
  if (!list.filter((one) => how(one) !== false).length) return []
  before.set(++last, was)
  changed(list[0]?.row.accountId)
  return [{ id: last, folder: null, seen: 0, starred: 0 }]
}

const read = ({ row, thread }: Talk, on: boolean) => {
  row.unread = !on
  for (const one of thread.messages) one.unread = !on
}

function newest<T extends { id: number }>(list: T[], one: Omit<T, 'id'> & { id?: number }) {
  const at = list.findIndex((it) => it.id === one.id)
  const next = { ...one, id: one.id || ++last } as T
  if (at < 0) list.push(next)
  else list[at] = next
  return next.id
}

const without = <T extends { id: number }>(list: T[], id: number) =>
  void list.splice(0, list.length, ...list.filter((one) => one.id !== id))

const accountOf = (id: number) => accounts.find((one) => one.id === id) ?? accounts[0]!

const local: LocalInfo = {
  state: 'ready',
  from: 'local',
  keys: [],
  model: MODELS[1].name,
  models: MODELS.slice(0, 2).map(({ name, size }) => ({ name, size })),
  part: 0,
  pulling: '',
  fits: MODELS[1].name,
  problem: '',
}

const REPLY =
  'Hi,\n\nThursday at ten works for me. I’ll bring the new version, without the toolbar.\n\nBest,\nLeni'

function say(text: string) {
  const mails = rowsOf(1, { kind: 'needs' })
    .slice(0, 3)
    .map(({ id, subject, sender }) => ({ id, subject, from: sender }))
  const answer = `Three mails wait for you. ${mails[0]?.from} asks for a quick look before lunch, that one is the most urgent. The others can wait until tomorrow.`
  const words = answer.split(' ')
  chat.lines.push({ id: ++last, mine: true, text, mails: [], draftId: '' })
  Object.assign(chat, { busy: true, doing: 'Reading your mail' })
  emit({ type: 'chat', chat })
  const line = { id: ++last, mine: false, text: '', mails: [] as typeof mails, draftId: '' }
  setTimeout(() => {
    chat.lines.push(line)
    chat.doing = ''
    const step = setInterval(() => {
      line.text = words.slice(0, line.text ? line.text.split(' ').length + 2 : 2).join(' ')
      if (line.text === answer) {
        clearInterval(step)
        line.mails = mails
        chat.busy = false
      }
      emit({ type: 'chat', chat })
    }, 45)
  }, 900)
}

const ONLY = 'This is only the look of Keni Mail, so nothing gets connected here.'
const never = async (): Promise<never> => {
  throw new Error(ONLY)
}

type Answers = {
  [K in keyof EngineApi]?: (
    ...args: Parameters<EngineApi[K]>
  ) => ReturnType<EngineApi[K]> | Awaited<ReturnType<EngineApi[K]>>
}

const api: Answers = {
  settings: () => settings,
  setSettings(patch) {
    Object.assign(settings, patch)
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? '{}') as object
    localStorage.setItem(KEPT, JSON.stringify({ ...kept, ...patch }))
    return settings
  },
  startTrial: () => ({ state: 'active', needed: false, key: '', since: 0, used: 1, limit: 3 }),
  license: () => ({ state: 'active', needed: false, key: '', since: 0, used: 1, limit: 3 }),
  accounts: () => accounts.map((one) => ({ ...one, unread: counts(one.id).unread['inbox'] ?? 0 })),
  updateAccount: (id, patch) => void Object.assign(accountOf(id), patch),
  addAccount: never,
  addOAuth: never,
  discover: async (email) => ({
    provider: 'custom',
    label: email.split('@')[1] ?? '',
    auth: 'password',
    imap: { host: `imap.${email.split('@')[1]}`, port: 993, security: 'tls' },
    smtp: { host: `smtp.${email.split('@')[1]}`, port: 465, security: 'tls' },
    username: email,
    source: 'autoconfig',
    help: '',
    helpUrl: '',
  }),
  counts,
  threads(accountId, view, limit, sort) {
    const rows = rowsOf(accountId, view, sort)
    return {
      rows: rows.slice(0, limit),
      total: rows.length,
      more: rows.length > limit,
      waiting: false,
    }
  },
  older: () => false,
  searchServer: () => 0,
  thread: (_, id) => talks.get(id)?.thread ?? null,
  inline: (id) => data.inline[id] ?? {},
  act: (ids, action) =>
    change(ids, (one) => {
      const { row, thread } = one
      if (action === 'read' || action === 'unread') return read(one, action === 'read')
      if (action === 'star' || action === 'unstar') {
        row.starred = thread.starred = action === 'star'
        return
      }
      if (action === 'delete') return void talks.delete(row.id)
      const [, folder] = /^folder:(\d+)$/.exec(action) ?? []
      const role = folder ? null : (action as Thread['role'])
      if (thread.role === role && thread.folder === Number(folder ?? 0)) return false
      Object.assign(thread, { role, folder: Number(folder ?? 0), snoozed: 0 })
      Object.assign(row, { folder: Number(folder ?? 0), snoozed: 0 })
    }),
  undo([token]) {
    for (const one of JSON.parse(before.get(token?.id ?? 0) ?? '[]') as Talk[]) {
      talks.set(one.row.id, one)
      closed.delete(one.row.id)
    }
    changed()
    return 0
  },
  snooze: (ids, until) =>
    change(ids, ({ row, thread }) => void (row.snoozed = thread.snoozed = until)),
  finish: (ids) =>
    change(ids, ({ row, thread }) => {
      if (!thread.task) return false
      closed.set(row.id, thread.task)
      thread.task = null
    }),
  reopen: (ids) =>
    void change(ids, ({ row, thread }) => {
      thread.task = closed.get(row.id) ?? null
      closed.delete(row.id)
    }),
  expect: (id, until) =>
    void change([id], ({ thread }) => {
      thread.task = until ? { kind: 'wait', high: false, since: Date.now(), until, why: '' } : null
    }),
  mute: (ids, on) => void change(ids, ({ thread }) => void (thread.muted = on)),
  setLabel: (ids, id) =>
    void change(ids, ({ row, thread }) => void (row.label = thread.label = id)),
  categorize(_, address, category) {
    const ids = [...talks.values()].filter((one) => one.row.address === address)
    change(
      ids.map((one) => one.row.id),
      ({ row, thread }) => void (row.category = thread.category = category ?? 'other'),
    )
  },
  readAll(accountId, view) {
    const ids = rowsOf(accountId, view).flatMap((one) => (one.unread ? one.id : []))
    change(ids, (one) => read(one, true))
    return ids.length
  },
  async empty(accountId, role) {
    const ids = rowsOf(accountId, { kind: 'role', role }).map((one) => one.id)
    for (const id of ids) talks.delete(id)
    changed()
    return ids.length
  },
  shelves: (accountId) => ({
    needs: rowsOf(accountId, { kind: 'needs' }),
    waits: of(accountId).flatMap((one) => (one.thread.task?.kind === 'wait' ? withTask(one) : [])),
    snoozed: rowsOf(accountId, { kind: 'snoozed' }),
    done: of(accountId).flatMap((one) => {
      const task = closed.get(one.row.id)
      return task ? withTask(one, task) : []
    }),
  }),
  subscriptions: (accountId) =>
    subscriptions
      .filter((one) => !accountId || one.accountId === accountId)
      .map((one) => ({ ...one, logo: siteOf(one.address.split('@')[1] ?? '') })),
  async leaveList(_, address) {
    for (const one of subscriptions) if (one.address === address) one.left = Date.now()
    return { how: 'done', url: '' }
  },
  listsToLeave: (ids) =>
    ids.flatMap((id) => {
      const one = talks.get(id)
      return one?.row.list
        ? { accountId: one.row.accountId, address: one.row.address, messageId: 1 }
        : []
    }),
  leaveLists: async (lists) => ({ sent: lists.length, manual: [], failed: [], skipped: 0 }),
  labels: () => labels,
  saveLabel(one) {
    const id = newest(labels, { kind: '', ...one })
    emit({ type: 'labels' })
    return id
  },
  removeLabel(id) {
    without(labels, id)
    emit({ type: 'labels' })
  },
  rules: () => rules,
  saveRule(one) {
    const id = newest(rules, one)
    emit({ type: 'rules' })
    return id
  },
  removeRule(id) {
    without(rules, id)
    emit({ type: 'rules' })
  },
  runRule: () => 3,
  templates: () => templates,
  saveTemplate(one) {
    const id = newest(templates, one)
    emit({ type: 'templates' })
    return id
  },
  removeTemplate(id) {
    without(templates, id)
    emit({ type: 'templates' })
  },
  async addFolder(accountId, name, color = '', icon = 'folder') {
    accountOf(accountId).folders.push({ id: ++last, name, path: name, role: null, color, icon })
    emit({ type: 'accounts' })
    return last
  },
  async changeFolder(id, patch) {
    for (const { folders } of accounts)
      for (const one of folders) if (one.id === id) Object.assign(one, patch)
    emit({ type: 'accounts' })
  },
  async removeFolder(id) {
    for (const { folders } of accounts) without(folders, id)
    emit({ type: 'accounts' })
  },
  addGroup(accountId, name, addresses) {
    const senders = addresses.map((address) => ({ name: '', address }))
    accountOf(accountId).groups.push({ id: ++last, name, senders })
    const id = last
    for (const address of addresses) api.categorize?.(accountId, address, `own:${id}`)
    emit({ type: 'accounts' })
    return id
  },
  renameGroup(id, name) {
    for (const { groups } of accounts) for (const one of groups) if (one.id === id) one.name = name
    emit({ type: 'accounts' })
  },
  removeGroup(id) {
    for (const { groups } of accounts) without(groups, id)
    emit({ type: 'accounts' })
  },
  logo: (site) => data.logos[site] ?? '',
  invite: (id) => invites[id] ?? null,
  async answerInvite(id, answer) {
    const one = invites[id]
    if (one) one.answer = answer
  },
  async preview(id) {
    const file = data.files[id]
    if (!file) throw new Error('Keni Mail can’t show this kind of file.')
    const bytes = file.data ? Uint8Array.from(atob(file.data), (one) => one.charCodeAt(0)) : null
    return { ...file, data: bytes }
  },
  saveAttachment: async () => 'Downloads',
  drafts: (accountId) =>
    [...drafts.values()].filter((one) => !accountId || one.accountId === accountId),
  draft: (id) => drafts.get(id) ?? null,
  saveDraft: (one) => void drafts.set(one.id, { ...one, updated: Date.now() }),
  deleteDraft: (id) => void drafts.delete(id),
  send(id, at) {
    const one = drafts.get(id)
    if (!one) return
    Object.assign(one, { state: 'scheduled', sendAt: at })
    if (at - Date.now() > 60_000) return
    setTimeout(
      () => {
        if (drafts.get(id)?.state !== 'scheduled') return
        drafts.delete(id)
        emit({ type: 'sent', draftId: id, ok: true, error: '' })
      },
      Math.max(0, at - Date.now()) + 700,
    )
  },
  unsend(id) {
    const one = drafts.get(id)
    if (one) Object.assign(one, { state: 'draft', sendAt: 0 })
    return one ?? null
  },
  contacts: (_, query) =>
    data.people
      .filter((one) => `${one.name} ${one.address}`.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 6),
  ai: async () => ({
    apps: ['Claude'],
    command: 'keni-mail',
    args: [],
    desktop: 'no',
    problem: '',
  }),
  asks: () => [],
  signIns: () => [],
  local: async () => ({
    ...local,
    from: settings.aiFrom,
    ...(settings.aiFrom === 'local' ? {} : { state: 'keyless' }),
  }),
  chat: () => chat,
  say,
  stopChat: () => void Object.assign(chat, { busy: false, doing: '' }),
  clearChat() {
    chat.lines = []
    emit({ type: 'chat', chat })
  },
  suggest: () => new Promise((done) => setTimeout(() => done(REPLY), 900)),
  rewrite: (text) => new Promise((done) => setTimeout(() => done(text), 700)),
}

async function answer({ data: { id, method, args } }: MessageEvent<Request>) {
  try {
    const run = api[method] as ((...all: unknown[]) => unknown) | undefined
    const result = await run?.(...args)
    port?.postMessage({ id, ok: true, result })
  } catch (error) {
    port?.postMessage({ id, ok: false, error: (error as Error).message })
  }
}

const nothing = () => {}
let running = { stay: true, start: false, mail: true } as Awaited<ReturnType<Bridge['running']>>
const commands = new Set<(name: string) => void>()

window.keni = {
  platform: 'win32',
  twelveHour: false,
  ready() {
    const { port1, port2 } = new MessageChannel()
    port = port1
    port.onmessage = (event) => void answer(event as MessageEvent<Request>)
    window.postMessage('engine-port', '*', [port2])
  },
  setTheme: setLook,
  setMenu: nothing,
  windowDo: (what) => what === 'reload' && location.reload(),
  checkUpdate: nothing,
  installUpdate: nothing,
  edit: (what) => void document.execCommand(what),
  testNote: nothing,
  deskReady: nothing,
  deskSize: nothing,
  deskOpen: nothing,
  onDeskCard: () => nothing,
  noteSettings: nothing,
  spell: nothing,
  openExternal: (url) => void window.open(url, '_blank', 'noopener'),
  ownWindow: nothing,
  print: async () => '',
  running: async () => running,
  setRunning: async (patch) => (running = { ...running, ...patch }),
  copy: (text) => navigator.clipboard.writeText(text),
  downloads: async () => 'Downloads',
  reveal: nothing,
  pickFiles: async () => [],
  pathOf: (file) => file.name,
  onCommand(run) {
    commands.add(run)
    return () => commands.delete(run)
  },
  onMailto: () => nothing,
  onTextMenu: () => nothing,
  onOpenThread: () => nothing,
  onFullscreen: () => nothing,
  onMaximized: () => nothing,
  onUpdate(run) {
    run({ state: 'latest', current: '0.1.0', next: '', notes: '', percent: 0 })
    return nothing
  },
}

// The app has this one in its own menu.
addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.key !== ',') return
  event.preventDefault()
  commands.forEach((run) => run('settings'))
})
