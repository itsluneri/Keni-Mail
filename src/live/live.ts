import { talk } from '../../design/asks.ts'
import { tell } from '../../design/cards.tsx'
import { desk, opened } from '../../design/desk.ts'
import { gate } from '../../design/gate.tsx'
import { logos } from '../../design/logo.tsx'
import { DAYS, post, type Mail, type Query } from '../../design/mails.ts'
import { ownerOf, settings } from '../../design/settings.ts'
import { arrange, isHere, NEEDS } from '../../design/sorting.ts'
import { hasLeft } from '../shared/leave.ts'
import { aiApps, mind, phone, type Source, type Where } from '../../design/source.ts'
import { blank, wordsOf } from '../../design/threads.ts'
import { nameOf } from '../shared/domain.ts'
import { blankDraft } from '../shared/draft.ts'
import { endOf, lookOf } from '../shared/files.ts'
import { folderKey } from '../shared/folders.ts'
import type {
  Action,
  Address,
  Attachment,
  Chat,
  Counts,
  Draft,
  EngineEvent,
  Message,
  Role,
  Security,
  Server,
  Thread,
  ThreadPage,
  ThreadRow,
  Undo,
  View,
} from '../shared/types.ts'
import { alone, bridge, engine, onEngine } from '../web/engine.ts'
import { quotable } from '../web/html.ts'
import { refine } from '../web/logo.ts'
import {
  accountAt,
  addressAt,
  folderFor,
  foldersNamed,
  isTyping,
  known,
  labelId,
  loadAccounts,
  loadLabels,
  loadLicense,
  loadRules,
  loadSettings,
  loadTemplates,
  settled,
  showMind,
} from './tie.ts'

/**
 * The real mails. The page shows what is in \`all\`, by the lists it has asked for so far, and changes that first. The
 * engine hears about it right after and says when something is different, then the list one sees is asked for once
 * more. Only a part of every list is ever here: the next ones come when somebody gets close to the end.
 */

/** So many mails come at once. More than fit on a big screen, and few enough to be there at once. */
const PAGE = 60
/** So many lists and conversations are remembered. */
const LISTS = 14
const TALKS = 40

const fails = (error: unknown) =>
  desk.say?.({
    text: error instanceof Error ? error.message : 'Something went wrong.',
    icon: 'help',
    stay: 7000,
  })

// ---- mails

const PLACE: Record<Role, Mail['place']> = {
  inbox: 'inbox',
  sent: 'sent',
  drafts: 'drafts',
  archive: 'archive',
  trash: 'trash',
  junk: 'spam',
}
const ROLE: Partial<Record<Mail['place'], Role>> = {
  inbox: 'inbox',
  snoozed: 'inbox',
  sent: 'sent',
  drafts: 'drafts',
  archive: 'archive',
  trash: 'trash',
  spam: 'junk',
}

let all = new Map<string, Mail>()
/** Mails that are in no list but are needed: an open one, or one that was just told about. */
const extra = new Set<string>()

/** The same conversation can stand in the inbox and in Sent, so the place is a part of its name. */
const nameFor = (thread: string, place: Mail['place']) =>
  place === 'inbox' || place === 'snoozed' ? thread : `${thread}~${place}`

function mailFrom(row: ThreadRow): Mail {
  const place = row.snoozed ? 'snoozed' : row.role ? PLACE[row.role] : 'folder'
  const mine = place === 'sent' || place === 'drafts'
  const folder = place === 'folder' ? folderFor(row.folder) : undefined
  return {
    id: nameFor(row.id, place),
    thread: row.id,
    accountId: row.accountId,
    account: addressAt(row.accountId),
    who: row.mine ? row.sender.replace(/^To (nobody$)?/, '') : row.sender,
    address: mine ? row.to : row.address,
    subject: row.subject === 'No subject' ? '' : row.subject,
    text: row.snippet,
    at: row.date,
    kind: row.category.startsWith('own:') ? 'important' : (row.category as Mail['kind']),
    place,
    unread: row.unread,
    starred: row.starred,
    count: row.count,
    files: row.files.length || !row.attachments ? row.files.map((one) => one || 'File') : ['File'],
    big: false,
    label: row.label,
    logo: row.logo,
    verdict: row.verdict,
    task: row.task,
    ...(row.snoozed && { until: row.snoozed }),
    ...(folder !== undefined && { folder }),
  }
}

/** Takes a mail in. If nothing in it is different the old one stays, and its row isn't drawn again. */
function take(mail: Mail) {
  const old = all.get(mail.id)
  if (old && JSON.stringify(old) === JSON.stringify(mail)) return old
  all.set(mail.id, mail)
  return mail
}

type List = { at: Where; ids: string[]; total: number; more: boolean; limit: number; old: boolean }
const lists = new Map<string, List>()
let now: Where = { account: 'All', box: 'Inbox', query: undefined, sort: 'newest' }

const written = ({ text, tags }: Query) =>
  [
    ...tags.map(({ word, value }) => {
      if (value === undefined) return word
      const day = word === 'after:' || word === 'before:' ? DAYS[value] : undefined
      if (!day) return `${word}"${value.replace(/"/g, '')}"`
      const two = (n: number) => String(n).padStart(2, '0')
      return `${word}${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`
    }),
    text,
  ]
    .join(' ')
    .trim()
/** A mailbox somebody has made. */
const customOf = (box: string) => settings.get().customs.find(({ name }) => name === box)
/** One that wants something else now is another list. */
const nameOfList = ({ account, box, query, sort }: Where) =>
  query
    ? `${account}\n?${written(query)}`
    : `${account}\n${box}\n${sort}\n${JSON.stringify(customOf(box)?.want ?? '')}`

const VIEWS: Record<string, View> = {
  Inbox: { kind: 'role', role: 'inbox' },
  Important: { kind: 'category', category: 'important' },
  News: { kind: 'category', category: 'news' },
  Notifications: { kind: 'category', category: 'notifications' },
  Other: { kind: 'category', category: 'other' },
  Sent: { kind: 'role', role: 'sent' },
  Drafts: { kind: 'role', role: 'drafts' },
  Starred: { kind: 'starred' },
  Snoozed: { kind: 'snoozed' },
  Archive: { kind: 'role', role: 'archive' },
  Spam: { kind: 'role', role: 'junk' },
  Trash: { kind: 'role', role: 'trash' },
  [NEEDS]: { kind: 'needs' },
}
const idOf = (account: string) => (account === 'All' ? 0 : (accountAt(account)?.id ?? 0))
/** An address that Keni has made has its own place, with only the mail to it and from it. */
const onlyOf = (account: string) =>
  account === 'All' || accountAt(account)?.email === account.toLowerCase() ? '' : account
/** A draft can be from one of these addresses, and is in the list of its account too. */
const isIn = (mail: Mail, account: string) =>
  account === 'All' ||
  mail.account === account ||
  (!onlyOf(account) && accountAt(mail.account)?.email === account.toLowerCase())
/** The lists of the engine that make up one of the page. A folder can be in more than one account. */
function viewsOf({ account, box, query }: Where): [id: number, view: View][] {
  const id = idOf(account)
  if (query) return [[id, { kind: 'search', query: written(query) }]]
  if (box === NEEDS)
    return [
      [id, { kind: 'needs' }],
      [id, { kind: 'waits' } as unknown as View],
    ]
  const view = VIEWS[box]
  if (view) return [[id, view]]
  const own = customOf(box)
  if (own) return [[id, { kind: 'custom', want: own.want }]]
  return foldersNamed(box)
    .filter(({ accountId }) => !id || accountId === id)
    .map(({ id: folder, accountId }) => [accountId, { kind: 'folder', id: folder }])
}

/** Goes up with every change that is made here. What was asked for before that is out of date when it comes. */
let edits = 0
/** So many changes are on their way to the engine. */
let busy = 0

const show = () => post.load({ all: [...all.values()] })

/** Throws out what no list has any more. */
function tidy() {
  while (lists.size > LISTS) {
    const oldest = [...lists.keys()].find((name) => name !== nameOfList(now))
    if (oldest === undefined) break
    lists.delete(oldest)
  }
  const used = new Set([...lists.values()].flatMap(({ ids }) => ids))
  const open = opened.get().id
  for (const [id, mail] of all)
    if (!used.has(id) && !extra.has(id) && id !== open && mail.place !== 'drafts') all.delete(id)
}

async function load(at: Where, limit = PAGE): Promise<boolean> {
  const name = nameOfList(at)
  const mine = edits
  const views = viewsOf(at)
  const [pages] = await Promise.all([
    Promise.all(
      views.map(([id, view]): Promise<ThreadPage> =>
        engine.threads(id, view, limit, at.sort, onlyOf(at.account)),
      ),
    ),
    at.box === 'Drafts' && !at.query ? loadDrafts() : undefined,
  ])
  const found = pages.flatMap(({ rows }) => rows.map(mailFrom))
  // Their logos come along, so none of them appears later than its mail. Most are here already.
  await logosOf(found.slice(0, 40), 150)
  if (mine !== edits || busy) return false
  const mails = found.map(take)
  if (at.box === 'Drafts' && !at.query)
    for (const mail of all.values())
      if (local.has(mail.id) && isIn(mail, at.account)) mails.push(mail)
  const had = lists.get(name)
  const ids = [...new Set(mails.map(({ id }) => id))]
  // One that only shows unread mail would take it away from whoever is reading it.
  const reads = opened.get().id
  const nth = reads && customOf(at.box) && !at.query ? (had?.ids.indexOf(reads) ?? -1) : -1
  if (reads && nth >= 0 && !ids.includes(reads) && all.has(reads)) ids.splice(nth, 0, reads)
  lists.delete(name)
  lists.set(name, {
    at,
    ids: had && had.ids.join() === ids.join() ? had.ids : ids,
    total: pages.reduce((sum, one) => sum + one.total, 0),
    more: pages.some(({ more }) => more),
    limit,
    old: false,
  })
  tidy()
  return true
}

let soon: ReturnType<typeof setTimeout> | undefined
let again = false
let loading = false
/** Asks for everything one sees once more. Several reasons in a row are one. */
function refresh(wait = 0) {
  clearTimeout(soon)
  soon = setTimeout(() => void renew(), wait)
}
async function renew() {
  if (busy) return
  if (loading) {
    again = true
    return
  }
  loading = true
  try {
    for (const list of lists.values()) list.old = true
    const at = now
    const talked = opened.get().id
    const thread = talked ? all.get(talked)?.thread : undefined
    const [fresh] = await Promise.all([
      alone ? true : load(at, lists.get(nameOfList(at))?.limit),
      alone ? undefined : loadCounts(at.account),
      alone ? undefined : loadDrafts(),
      waits && loadWaits(),
      thread && loadTalk(thread),
    ])
    if (!fresh) again = true
    show()
  } catch (error) {
    fails(error)
  } finally {
    loading = false
    if (again && !busy) {
      again = false
      refresh(20)
    }
  }
}

const seen = new WeakMap<List, { from: Mail[]; mails: Mail[] }>()
function rows(at: Where, from: Mail[]) {
  const list = lists.get(nameOfList(at))
  if (!list) return undefined
  const last = seen.get(list)
  if (last?.from === from) return last.mails
  const byId = new Map(from.map((mail) => [mail.id, mail]))
  // The engine has looked at the whole mail, and here is only its beginning.
  const own = customOf(at.box)
  const here = (mail: Mail) =>
    at.query
      ? mail.place !== 'trash' && mail.place !== 'spam'
      : at.box === NEEDS
        ? !!live.task(mail)
        : own
          ? own.want.where === 'inbox'
            ? mail.place === 'inbox'
            : mail.place !== 'trash' && mail.place !== 'spam'
          : isHere(mail, at.box)
  let mails = list.ids.flatMap((id) => byId.get(id) ?? []).filter(here)
  // They come out of more than one list of the engine.
  if (at.box === NEEDS || at.box === 'Drafts' || viewsOf(at).length > 1)
    mails = arrange(mails, at.query ? '' : at.box, at.sort)
  const before = last?.mails
  if (before?.length === mails.length && before.every((mail, n) => mail === mails[n]))
    mails = before
  seen.set(list, { from, mails })
  return mails
}

let reaching = false
async function more() {
  const list = lists.get(nameOfList(now))
  if (reaching || !list?.more) return
  reaching = true
  const { at, limit, ids } = list
  try {
    // Everything that is on this computer is shown already, so older ones come from the server.
    if (list.total <= ids.length && !at.query)
      await Promise.all(viewsOf(at).map(([id, view]) => engine.older(id, view)))
    if (at === now || nameOfList(at) === nameOfList(now)) {
      await load(at, limit + PAGE)
      show()
    }
  } catch {
    list.more = false
  } finally {
    reaching = false
  }
}

// ---- numbers

const counts = new Map<string, Counts>()
let shownCounts = ''
async function loadCounts(account: string) {
  const got = await engine.counts(idOf(account), onlyOf(account))
  for (const { id, want } of settings.get().customs)
    got.unread[`custom:${id}`] = await engine.unreadIn(
      idOf(account),
      { kind: 'custom', want },
      onlyOf(account),
    )
  counts.set(account, got)
  const next = JSON.stringify(got)
  if (next === shownCounts) return
  shownCounts = next
}
const KEYS: Record<string, string> = {
  Inbox: 'inbox',
  [NEEDS]: 'needs',
  Important: 'important',
  News: 'news',
  Notifications: 'notifications',
  Other: 'other',
  Starred: 'starred',
  Snoozed: 'snoozed',
  Spam: 'junk',
}
function count(account: string, box: string, mails: Mail[]) {
  if (box === 'Drafts')
    return mails.filter((mail) => mail.place === 'drafts' && isIn(mail, account)).length
  const it = counts.get(account)
  if (!it) return 0
  const key = KEYS[box]
  if (key) return it.unread[key] ?? 0
  const own = customOf(box)
  if (own) return it.unread[`custom:${own.id}`] ?? 0
  const id = idOf(account)
  return foldersNamed(box)
    .filter(({ accountId }) => !id || accountId === id)
    .reduce((sum, one) => sum + (it.unread[folderKey(one.accountId, one.path)] ?? 0), 0)
}

// ---- conversations

const talks = new Map<string, Thread>()
/** What was just sent, until the engine has it in the conversation. */
const pending = new Map<string, { thread: string; message: Message }>()

async function loadTalk(id: string, accountId = 0) {
  const got = await engine.thread(accountId, id)
  if (!got) {
    talks.delete(id)
    return null
  }
  const old = talks.get(id)
  talks.delete(id)
  talks.set(id, old && JSON.stringify(old) === JSON.stringify(got) ? old : got)
  const [oldest] = talks.keys()
  if (talks.size > TALKS && oldest !== undefined) talks.delete(oldest)
  return got
}

const made = new WeakMap<Mail, { of: Thread | undefined; sent: number; thread: Thread }>()
/** The conversation as it is after everything that was changed on the page. */
function thread(mail: Mail): Thread {
  const of = talks.get(mail.thread ?? '')
  const last = made.get(mail)
  if (last && last.of === of && last.sent === pending.size) return last.thread
  const sent = [...pending.values()].filter((one) => one.thread === mail.thread)
  const messages = [
    ...(of?.messages.filter((one) => !one.draft) ?? []),
    ...sent.map(({ message }) => message),
  ]
  const thread: Thread = {
    id: mail.thread ?? mail.id,
    accountId: mail.accountId ?? 0,
    subject: of?.subject ?? (mail.subject || 'No subject'),
    starred: mail.starred,
    role: ROLE[mail.place] ?? null,
    folder: 0,
    snoozed: mail.until ?? 0,
    category: mail.kind,
    label: mail.label ?? of?.label ?? 0,
    muted: mail.muted ?? of?.muted ?? false,
    task: mail.done || mail.waits !== undefined ? live.task(mail) : (of?.task ?? null),
    nudge: of?.nudge ?? '',
    messages: messages.length
      ? messages
      : [
          {
            ...blank,
            from: { name: mail.who, address: mail.address ?? '' },
            subject: mail.subject,
            date: mail.at,
            snippet: mail.text,
            loaded: false,
          },
        ],
  }
  made.set(mail, { of, sent: pending.size, thread })
  return thread
}

/** Gets one that is in no list: from a notification, an answer of the AI, or another window. */
async function fetchMail(id: string) {
  if (id.startsWith('d')) {
    const draft = await engine.draft(id.slice(1))
    if (draft) {
      takeDraft(draft)
      show()
      return true
    }
  }
  const [name = id] = id.split('~')
  const got = await loadTalk(name)
  const last = got?.messages.findLast((one) => !one.draft)
  if (!got || !last) return false
  const theirs = got.messages.findLast((one) => !one.mine && !one.draft) ?? last
  const place = got.snoozed ? 'snoozed' : got.role ? PLACE[got.role] : 'folder'
  const mine = place === 'sent'
  const who = mine ? (last.to[0] ?? last.from) : theirs.from
  const folder = place === 'folder' ? folderFor(got.folder) : undefined
  all.set(id, {
    id,
    thread: name,
    accountId: got.accountId,
    account: addressAt(got.accountId),
    who: nameOf(who),
    address: who.address,
    subject: got.subject === 'No subject' ? '' : got.subject,
    text: last.snippet,
    at: last.date,
    kind: got.category.startsWith('own:') ? 'important' : (got.category as Mail['kind']),
    place,
    unread: got.messages.some((one) => one.unread),
    starred: got.starred,
    count: got.messages.filter((one) => !one.draft).length,
    files: last.attachments.filter((one) => !one.inline).map((one) => one.name),
    big: false,
    label: got.label,
    logo: theirs.logo,
    verdict: theirs.verdict,
    task: got.task,
    ...(got.snoozed && { until: got.snoozed }),
    ...(folder !== undefined && { folder }),
  })
  extra.add(id)
  show()
  return true
}

function ready(id: string): Promise<boolean> | undefined {
  const mail = all.get(id)
  if (!mail) return fetchMail(id)
  if (mail.place === 'drafts') return draftReady(mail)
  if (!mail.thread || talks.has(mail.thread)) {
    if (mail.thread) void loadTalk(mail.thread, mail.accountId).then(show, () => {})
    return undefined
  }
  return loadTalk(mail.thread, mail.accountId).then((got) => {
    // The next one is probably opened next.
    const ids = lists.get(nameOfList(now))?.ids ?? []
    const next = all.get(ids[ids.indexOf(id) + 1] ?? '')
    if (next?.thread && !talks.has(next.thread))
      setTimeout(() => void loadTalk(next.thread!, next.accountId).catch(() => {}), 250)
    return !!got
  })
}

// ---- drafts

/** The ones on this computer, by their name in the list, and those another device has made once they are read. */
const local = new Map<string, Draft>()
const far = new Map<string, Draft>()

/** On the page every draft says who it is from. The engine only wants that for other addresses. */
const toPage = (draft: Draft): Draft => {
  const { email = '', name = '' } =
    known.accounts.find(({ id }) => id === draft.accountId) ??
    ({} as { email?: string; name?: string })
  return { ...draft, from: draft.from ?? { name, address: email } }
}
const toEngine = (draft: Draft): Draft => {
  const { from, ...rest } = draft
  const account = known.accounts.find(({ id }) => id === draft.accountId)
  return from && from.address !== account?.email ? draft : rest
}

function takeDraft(draft: Draft) {
  const id = `d${draft.id}`
  const mine = toPage(draft)
  local.set(id, mine)
  const [to] = draft.to
  take({
    id,
    account: addressAt(draft.accountId),
    accountId: draft.accountId,
    who: to ? nameOf(to) : '',
    address: to?.address ?? '',
    subject: draft.subject,
    text: wordsOf(draft.html).replace(/\s+/g, ' '),
    at: draft.updated || Date.now(),
    kind: 'important',
    place: 'drafts',
    unread: false,
    starred: false,
    count: 1,
    files: draft.files.map(({ name }) => name),
    big: false,
    logo: '',
    verdict: 'ok',
    ...(draft.threadId && { answers: draft.threadId }),
    ...(draft.state === 'scheduled' && { leaves: draft.sendAt }),
  })
  return id
}

async function loadDrafts() {
  const got = await engine.drafts(0)
  // One that leaves in a moment isn't a draft any more, and one that is being written is newer here.
  const mine = got.filter(({ id }) => !pending.has(id))
  const ids = new Set(mine.map(({ id }) => `d${id}`))
  for (const id of local.keys())
    if (!ids.has(id) && !saving.has(id.slice(1))) {
      local.delete(id)
      all.delete(id)
    }
  for (const draft of mine) if (!saving.has(draft.id)) takeDraft(draft)
}

const saving = new Map<string, ReturnType<typeof setTimeout>>()
const kept = new Map<string, string>()
function keep(draft: Draft, soon = false) {
  clearTimeout(saving.get(draft.id))
  const save = () => {
    saving.delete(draft.id)
    const text = JSON.stringify(draft)
    if (kept.get(draft.id) === text) return
    kept.set(draft.id, text)
    local.set(`d${draft.id}`, draft)
    engine.saveDraft(toEngine(draft)).catch(fails)
  }
  if (!soon) return save()
  // The first look at an answer is not yet a change.
  if (!kept.has(draft.id) && !saving.has(draft.id) && !local.has(`d${draft.id}`))
    kept.set(draft.id, JSON.stringify(draft))
  saving.set(draft.id, setTimeout(save, 800))
}
function drop(draft: Draft) {
  clearTimeout(saving.get(draft.id))
  saving.delete(draft.id)
  kept.delete(draft.id)
  const there = local.delete(`d${draft.id}`)
  if (there || draft.serverId) engine.deleteDraft(draft.id, draft.serverId).catch(fails)
}

/** A draft that would leave by itself stays here from the moment one opens it. One from another device is read. */
function draftReady(mail: Mail): Promise<boolean> | undefined {
  const mine = local.get(mail.id)
  if (mine) {
    if (mine.state !== 'scheduled') return undefined
    return engine.unsend(mine.id).then((draft) => {
      if (!draft) throw new Error('Too late, it’s already being sent.')
      takeDraft(draft)
      show()
      return true
    })
  }
  if (far.has(mail.id) || !mail.thread || !mail.accountId) return undefined
  const { thread, accountId } = mail
  return engine.serverDraft(accountId, thread).then(async (found) => {
    if (!found) return false
    const { message, bcc } = found
    const inside = /cid:/i.test(message.html) ? await engine.inline(message.id) : {}
    const { html, left } = quotable(message, inside)
    const refs = message.references.split(' ').filter(Boolean)
    const account = known.accounts.find(({ id }) => id === accountId)
    far.set(
      mail.id,
      toPage(
        blankDraft(
          { id: accountId, email: account?.email ?? '', signature: '' },
          {
            to: message.to,
            cc: message.cc,
            bcc: bcc ?? [],
            subject: message.subject,
            html,
            files: message.attachments
              .filter((one) => !one.inline || left.includes(one.cid))
              .map((one) => ({ name: one.name, path: `attachment:${one.id}`, size: one.size })),
            inReplyTo: refs.at(-1) ?? '',
            references: refs.join(' '),
            serverId: message.id,
          },
        ),
      ),
    )
    return true
  })
}

// ---- changes

/** How to take back where a mail was moved, for as long as somebody might want to. */
const ways = new Map<string, { undo: Undo; back: string }>()
const placeOf = (mail: Mail) => `${mail.place} ${mail.folder ?? ''}`

/** Does something in the engine that the page shows already. If it fails, the truth comes back. */
async function run(job: () => Promise<unknown>) {
  edits++
  busy++
  try {
    await job()
  } catch (error) {
    fails(error)
  } finally {
    edits++
    busy--
    refresh()
  }
}

const ACTS: Partial<Record<Mail['place'], Action>> = {
  inbox: 'inbox',
  archive: 'archive',
  trash: 'trash',
  spam: 'junk',
}
const NOTHING: Partial<Record<Mail['place'], string>> = {
  archive: 'This isn’t in the inbox, so there is nothing to archive.',
  trash: 'It’s in Trash already',
  spam: 'It’s in Spam already',
  inbox: 'It’s in the inbox already',
}

/** Puts those together that need the same. */
function groups<T>(mails: Mail[], by: (mail: Mail) => T) {
  const out = new Map<T, Mail[]>()
  for (const mail of mails) out.set(by(mail), [...(out.get(by(mail)) ?? []), mail])
  return out
}
const threadsOf = (mails: Mail[]) => [...new Set(mails.flatMap(({ thread }) => thread ?? []))]

async function move(mails: Mail[], was: Map<string, Mail>) {
  const back = mails.filter((mail) => ways.get(mail.id)?.back === placeOf(mail))
  if (back.length) {
    const undo = new Set(back.map((mail) => ways.get(mail.id)!.undo))
    for (const { id } of back) ways.delete(id)
    for (const one of undo) await engine.undo(one)
  }
  const others = mails.filter((mail) => !back.includes(mail))
  for (const [key, some] of groups(others, (mail) => `${placeOf(mail)} ${mail.until ?? 0}`)) {
    const [{ place, folder, until = 0 }] = some as [Mail]
    const ids = threadsOf(some)
    if (!ids.length) continue
    let undo: Undo = []
    if (place === 'snoozed') undo = await engine.snooze(ids, until)
    else {
      const slept = some.filter(({ id }) => was.get(id)?.place === 'snoozed')
      if (slept.length) await engine.snooze(threadsOf(slept), 0)
      if (place === 'folder') {
        await settled()
        const name = settings.get().folders.find(({ id }) => id === folder)?.name ?? ''
        for (const [accountId, those] of groups(some, (mail) => mail.accountId ?? 0)) {
          // Not every account has every folder. It is made where it is missing.
          const there = foldersNamed(name).find((one) => one.accountId === accountId)?.id
          const to = there ?? (await engine.addFolder(accountId, name))
          undo.push(...(await engine.act(threadsOf(those), `folder:${to}`)))
        }
      } else {
        const act = ACTS[place]
        if (act) undo = await engine.act(ids, act)
        if (act && !undo.length && !slept.length)
          desk.say({ text: NOTHING[place] ?? 'It’s there already' })
      }
    }
    for (const { id } of some) {
      const from = was.get(id)
      if (from && undo.length) ways.set(id, { undo, back: placeOf(from) })
    }
    void key
  }
}

function changed(before: Mail[], after: Mail[]) {
  all = new Map(after.map((mail) => [mail.id, mail]))
  const was = new Map(before.map((mail) => [mail.id, mail]))
  const some: Mail[] = []
  for (const mail of after) {
    const old = was.get(mail.id)
    was.delete(mail.id)
    if (old === mail) continue
    if (!old) {
      // It was undone, but had left all lists by then.
      if (ways.has(mail.id)) some.push(mail)
      continue
    }
    some.push(mail)
  }
  const old = new Map(before.map((mail) => [mail.id, mail]))
  const gone = [...was.values()].filter(({ place, thread }) => place !== 'drafts' && thread)
  const drafts = some.filter(({ id }) => old.get(id)?.place === 'drafts')
  for (const mail of drafts) {
    const draft = local.get(mail.id)
    if (mail.place !== 'trash') continue
    if (draft) drop(draft)
    else if (mail.thread) void run(() => engine.act([mail.thread!], 'trash'))
  }
  const real = some.filter(
    (mail) => mail.thread && mail.place !== 'drafts' && old.get(mail.id)?.place !== 'drafts',
  )
  const differs = (name: keyof Mail) =>
    real.filter((mail) => old.has(mail.id) && old.get(mail.id)![name] !== mail[name])
  const jobs: (() => Promise<unknown>)[] = []

  const moved = real.filter((mail) => {
    const from = old.get(mail.id)
    return !from || placeOf(from) !== placeOf(mail) || (from.until ?? 0) !== (mail.until ?? 0)
  })
  if (moved.length) jobs.push(() => move(moved, old))
  // Where mail goes is decided for a sender, so all of it goes there from then on.
  for (const [, mails] of groups(
    differs('kind').filter(({ place }) => place === 'inbox'),
    (mail) => `${mail.accountId} ${mail.address} ${mail.kind}`,
  )) {
    const [{ accountId = 0, address = '', kind }] = mails as [Mail]
    jobs.push(async () => engine.categorize(accountId, address, kind))
  }
  for (const [on, mails] of groups(differs('unread'), (mail) => mail.unread))
    jobs.push(() => engine.act(threadsOf(mails), on ? 'unread' : 'read'))
  for (const [on, mails] of groups(differs('starred'), (mail) => mail.starred))
    jobs.push(() => engine.act(threadsOf(mails), on ? 'star' : 'unstar'))
  for (const [label, mails] of groups(differs('label'), (mail) => mail.label ?? 0))
    jobs.push(async () => {
      await settled()
      await engine.setLabel(threadsOf(mails), labelId(label))
    })
  for (const [on, mails] of groups(differs('muted'), (mail) => !!mail.muted))
    jobs.push(() => engine.mute(threadsOf(mails), on))
  for (const [on, mails] of groups(differs('done'), (mail) => !!mail.done))
    jobs.push(async () => {
      if (on) await engine.finish(threadsOf(mails))
      else await engine.reopen(threadsOf(mails))
    })
  for (const mail of differs('waits'))
    if (!mail.done && mail.waits !== undefined)
      jobs.push(() => engine.expect(mail.thread!, mail.waits!))
  for (const mail of differs('trusted'))
    if (mail.trusted) jobs.push(() => engine.trustSender(mail.accountId ?? 0, mail.thread!))
  const senders = (mails: Mail[]) =>
    [...groups(mails, (mail) => `${mail.accountId} ${mail.address}`).values()].map(
      ([mail]) => mail!,
    )
  for (const { accountId = 0, address = '' } of senders(
    differs('pictures').filter((mail) => mail.pictures),
  ))
    jobs.push(() => engine.trustImages(accountId, address))
  for (const mail of senders(differs('left').filter((mail) => mail.left)))
    jobs.push(() => leave(mail))
  if (gone.length) jobs.push(() => engine.act(threadsOf(gone), 'delete'))
  if (jobs.length)
    void run(async () => {
      for (const job of jobs) await job()
    })
}

/** Tells a newsletter to stop, in whatever way it offers. */
async function leave(one: Pick<Mail, 'accountId' | 'address' | 'who'>, says = false) {
  const { accountId = 0, address = '', who } = one
  const { how, url } = await engine.leaveList(accountId, address)
  if (how === 'done') {
    if (says) desk.say({ text: `Unsubscribed from ${who}`, icon: 'check' })
    return
  }
  if (how === 'mail') return desk.say({ text: `${who} gets a mail that says stop`, icon: 'check' })
  if (how === 'page') {
    bridge.openExternal(url)
    return desk.say({
      text: 'Finish it on the page that just opened',
      icon: 'web',
      stay: 12_000,
      label: 'It’s done',
      run: () => void engine.markLeft(accountId, address),
    })
  }
  mailto(url)
}

/** Opens a mail that a link describes. */
export function mailto(url: string) {
  const [people = '', query = ''] = url.replace(/^mailto:/i, '').split('?')
  const fields = new URLSearchParams(query.replace(/\+/g, '%2B'))
  const read = (value: string | null): Address[] =>
    (value ?? '')
      .split(',')
      .map((one) => ({ name: '', address: one.trim() }))
      .filter((one) => one.address.includes('@'))
  let to = people
  try {
    to = decodeURIComponent(people)
  } catch {
    // It was not written the way it should be, so it is taken as it is.
  }
  const body = fields.get('body')
  desk.compose({
    to: read(to),
    cc: read(fields.get('cc')),
    bcc: read(fields.get('bcc')),
    subject: fields.get('subject') ?? '',
    ...(body && {
      html: `<div>${body
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/\r?\n/g, '</div><div>')}</div>`,
    }),
  })
}

// ---- who waits

let waits = false
let waiting: Mail[] = []
async function loadWaits() {
  const { rows } = await engine.threads(0, { kind: 'needs' }, 30)
  waiting = rows.filter(({ task }) => task?.kind === 'answer').map(mailFrom)
  for (const mail of waiting) {
    if (!all.has(mail.id)) all.set(mail.id, mail)
    extra.add(mail.id)
  }
}

// ---- people

const people = new Map<string, Address>()
const meet = (some: Address[]) => {
  for (const one of some) if (!people.has(one.address)) people.set(one.address, one)
  return some
}

const related = new Map<string, Mail[]>()
function others(mail: Mail) {
  const { address = '', accountId = 0 } = mail
  if (!address || mail.place === 'sent') return []
  const had = related.get(address)
  if (!had) {
    related.set(address, [])
    void engine
      .threads(accountId, { kind: 'search', query: `from:"${address}"` }, 6)
      .then(({ rows }) => {
        related.set(
          address,
          rows.filter((row) => row.role !== 'trash' && row.role !== 'junk').map(mailFrom),
        )
        const [oldest] = related.keys()
        if (related.size > TALKS && oldest !== undefined) related.delete(oldest)
        show()
      })
      .catch(() => {})
  }
  return (had ?? []).filter(({ thread }) => thread !== mail.thread).slice(0, 3)
}

// ---- pictures and files

const marks = new Map<string, { src: string; tone: string } | null>()
let drawn = 0
/** The logos of these mails, or as many of them as come in that time. */
export const logosOf = (mails: Mail[], wait: number) => {
  const sites = [...new Set(mails.map((mail) => mail.logo ?? '').filter(Boolean))]
  const all = Promise.all(sites.map((site) => (logo(site), coming.get(site))))
  return Promise.race([all, new Promise((done) => setTimeout(done, wait))])
}
const coming = new Map<string, Promise<unknown>>()
function logo(site: string) {
  const had = marks.get(site)
  if (had !== undefined) return had ?? undefined
  marks.set(site, null)
  const job = engine
    .logo(site)
    .then((data) => (data ? refine(data) : null))
    .then((found) => {
      if (!found) return
      marks.set(site, found)
      // Several come in one after the other. They are drawn together.
      drawn ||= requestAnimationFrame(() => {
        drawn = 0
        logos.save({ here: logos.get().here + 1 })
      })
    })
    .catch(() => {})
  coming.set(site, job)
  return undefined
}

const TYPES: Record<string, string> = {
  svg: 'image/svg+xml',
  jpg: 'image/jpeg',
  jpe: 'image/jpeg',
  ico: 'image/x-icon',
}
const files = new Map<number, string | Promise<string>>()
function file(one: Attachment) {
  const had = files.get(one.id)
  if (had !== undefined) return had
  const look = lookOf(one.name)
  const end = endOf(one.name)
  const type =
    look === 'pdf'
      ? 'application/pdf'
      : look === 'image'
        ? (TYPES[end] ?? `image/${end}`)
        : 'text/plain;charset=utf-8'
  const job = engine.preview(one.id).then(
    ({ data, text }) => {
      const url = URL.createObjectURL(new Blob([data ?? text], { type }))
      files.set(one.id, url)
      // Big pictures shouldn't stay forever.
      for (const [id, old] of files) {
        if (files.size <= 60) break
        if (typeof old === 'string') URL.revokeObjectURL(old)
        files.delete(id)
      }
      return url
    },
    (error: unknown) => {
      files.delete(one.id)
      throw error
    },
  )
  files.set(one.id, job)
  return job
}

const inside = new Map<number, Record<string, string>>()

// ---- the AI

function showChat({ lines, doing, busy }: Chat) {
  const ids = lines.flatMap(({ mails }) => mails.map(({ id }) => id))
  const missing = busy ? [] : [...new Set(ids)].filter((id) => !all.has(id))
  const put = () =>
    talk.save({
      busy,
      doing,
      lines: lines.map(({ id, mine, text, mails, draftId, failed }) => ({
        id,
        mine,
        text,
        mails: mails.map((one) => ({ id: one.id, says: one.subject })),
        ...(draftId && { draft: draftId }),
        ...(failed && { failed }),
      })),
    })
  put()
  if (missing.length)
    void Promise.all(missing.map((id) => fetchMail(id).catch(() => false))).then(put)
}

// ---- all of it

const other = ({ host, security }: Server): Security =>
  security === 'tls'
    ? 'starttls'
    : security === 'starttls' && /^(localhost|127\.0\.0\.1)$/.test(host)
      ? 'none'
      : 'tls'

export const live: Source = {
  live: true,
  rows,
  look(at) {
    now = at
    const list = lists.get(nameOfList(at))
    if (list && !list.old) return
    void load(at, list?.limit)
      .then((done) => (done ? show() : refresh(20)))
      .catch(fails)
    if (!counts.has(at.account)) void loadCounts(at.account).then(show, () => {})
  },
  near(at) {
    if (!lists.has(nameOfList(at))) void load(at).catch(() => {})
  },
  more: () => void more(),
  count,
  total: () => lists.get(nameOfList(now))?.total ?? 0,
  readAll(account, box) {
    void run(async () => {
      for (const [id, view] of viewsOf({ account, box, query: undefined, sort: 'newest' }))
        await engine.readAll(id, view, onlyOf(account))
    })
  },
  empty(account, box) {
    const role = box === 'Spam' ? 'junk' : 'trash'
    void run(async () => {
      const n = await engine.empty(idOf(account), role)
      desk.say({ text: `${n === 1 ? 'One mail' : `${n} mails`} deleted for good`, icon: 'trash' })
    })
  },
  changed,
  async peek(want, most = 3) {
    const { rows, total } = await engine.threads(0, { kind: 'custom', want }, most)
    return { total, mails: rows.map(mailFrom) }
  },
  async newsletters(account) {
    const found = await engine.subscriptions(idOf(account))
    for (const one of found.slice(0, 60)) if (one.logo) logo(one.logo)
    return found.map(({ accountId, name, logo: site, left, ...one }) => ({
      ...one,
      account: addressAt(accountId),
      who: name,
      site,
      left: hasLeft(left, one.last),
    }))
  },
  leave: ({ account, address, who }) =>
    leave({ accountId: idOf(account), address, who }, true).catch(fails),
  ready,
  thread,
  verdict(mail) {
    if (mail.trusted) return { verdict: 'ok', why: [] }
    const last = talks.get(mail.thread ?? '')?.messages.findLast((one) => !one.mine)
    return { verdict: mail.verdict ?? 'ok', why: last?.why ?? [] }
  },
  task(mail) {
    if (mail.done) return null
    const { waits } = mail
    if (waits === undefined) return mail.task ?? null
    return waits > 0 ? { kind: 'wait', high: false, since: mail.at, until: waits, why: '' } : null
  },
  site: (mail) => (mail.place === 'spam' ? undefined : mail.logo || undefined),
  address: (mail) => mail.address ?? '',
  others,
  waits() {
    if (!waits) {
      waits = true
      void loadWaits().then(show, () => {})
    }
    return waiting
      .map((mail) => all.get(mail.id) ?? mail)
      .filter((mail) => live.task(mail)?.kind === 'answer' && isHere(mail, 'Inbox'))
      .map((mail) => ({ mail, what: mail.task?.why || mail.subject }))
  },
  people: () => [...people.values()],
  async find(words) {
    const found = meet(await engine.contacts(0, words))
    const word = words.trim().toLowerCase()
    // One can write to oneself too, and then that one is meant.
    const mine = settings
      .get()
      .owners.flatMap(({ address, name, others }) =>
        [address, ...others].map((one) => ({ name, address: one })),
      )
      .filter((one) => word && one.address.toLowerCase().includes(word))
    const own = new Set(mine.map((one) => one.address.toLowerCase()))
    return [...mine, ...found.filter((one) => !own.has(one.address.toLowerCase()))].slice(0, 6)
  },
  draft: (mail) => local.get(mail.id) ?? far.get(mail.id),
  keep,
  drop,
  editing: (id) => void engine.editing(id).catch(() => {}),
  send(draft, at, message) {
    clearTimeout(saving.get(draft.id))
    saving.delete(draft.id)
    kept.delete(draft.id)
    pending.set(draft.id, { thread: draft.threadId, message })
    local.delete(`d${draft.id}`)
    void run(async () => {
      try {
        await engine.saveDraft(toEngine(draft))
        await engine.send(draft.id, at)
      } catch (error) {
        pending.delete(draft.id)
        throw error
      }
    })
  },
  unsend(draft) {
    pending.delete(draft.id)
    void run(async () => {
      if (!(await engine.unsend(draft.id))) throw new Error('Too late, it’s already sent.')
    })
  },
  attach(one) {
    const path = bridge.pathOf(one)
    if (path) return { name: one.name, path, size: one.size }
    desk.say({ text: 'Save this on your computer first, then attach it.', icon: 'files' })
    return undefined
  },
  suggest: (mail) => engine.suggest(mail.thread ?? ''),
  brief: (mail, what) => engine.brief(mail.thread ?? '', what),
  rewrite: (text, how) => engine.rewrite(text, how),
  ask(text, about) {
    if (mind.get().state === 'ready') return void engine.say(text, about?.thread ?? '')
    const { lines } = talk.get()
    const id = (lines.at(-1)?.id ?? 0) + 1
    talk.save({
      lines: [
        ...lines,
        { id, mine: true, text },
        {
          id: id + 1,
          text: '',
          failed: 'The AI isn’t set up yet. You can do that in the settings.',
        },
      ],
    })
  },
  stop: () => void engine.stopChat(),
  forget() {
    talk.save({ lines: [], busy: false })
    void engine.clearChat()
  },
  carried: (message) => inside.get(message.id) ?? {},
  async inline(message) {
    const had = inside.get(message.id)
    if (had) return had
    const found = await engine.inline(message.id)
    inside.set(message.id, found)
    const [oldest] = inside.keys()
    if (inside.size > 30 && oldest !== undefined) inside.delete(oldest)
    return found
  },
  invite: (message) => engine.invite(message.id),
  answer: (message, answer) => engine.answerInvite(message.id, answer),
  calendar: ({ fileId }) => void engine.openAttachment(fileId).catch(fails),
  shows: ({ name }) => !!lookOf(name),
  file,
  save(some) {
    void (async () => {
      const dir = await bridge.downloads()
      let path = ''
      for (const { id } of some) path = await engine.saveAttachment(id, dir)
      desk.say({
        text:
          some.length === 1
            ? `${some[0]!.name} is in Downloads`
            : `${some.length} files are in Downloads`,
        icon: 'check',
        label: 'Show',
        run: () => bridge.reveal(path),
      })
    })().catch(fails)
  },
  openFile: ({ id }) => void engine.openAttachment(id).catch(fails),
  logo,
  changelog: () => engine.changelog(),
  print: (html, title) => void bridge.print(html, title, 'print').catch(fails),
  open: (address) => bridge.openExternal(address),
  own: (mail) => bridge.ownWindow(mail.accountId ?? 0, mail.thread ?? ''),
  copy: (text) => void bridge.copy(text),
  window: (what) => bridge.windowDo(what),
  sync: (account) => void engine.sync(idOf(account)),
  syncing: (account) =>
    settings
      .get()
      .owners.some(
        ({ address, state }) =>
          (account === 'All' || accountAt(account)?.email === address) &&
          (state === 'syncing' || state === 'connecting'),
      ),
  test: () => bridge.testNote(!settings.get().sound, false),

  accounts: {
    discover: (address, as) => engine.discover(address, (as || undefined) as 'proton' | undefined),
    async join({ address, name, password, found }) {
      const { provider, username, source: known, ...rest } = found
      let { imap, smtp } = rest
      const add = () =>
        engine.addAccount({
          email: address,
          name,
          password,
          provider,
          username: username || address,
          imap,
          smtp,
        })
      // For servers that were typed in, only the port says how they are kept safe. If that was wrong, the other way
      // is tried. Without any of it only a server on this computer is fine.
      for (let left = known === 'none' ? 5 : 0; ; left--)
        try {
          await add()
          break
        } catch (error) {
          const text = error instanceof Error ? error.message : ''
          if (!left || !/SSL/.test(text)) throw error
          if (/not go out/.test(text)) smtp = { ...smtp, security: other(smtp) }
          else imap = { ...imap, security: other(imap) }
        }
      await loadAccounts()
    },
    async oauth({ address, name, at }) {
      await engine.addOAuth({ email: address, name, provider: at })
      await loadAccounts()
    },
    client: (at) =>
      !!(at === 'gmail' ? known.settings?.googleClientId : known.settings?.microsoftClientId),
    async saveClient(at, id, secret) {
      known.settings = await engine.setSettings(
        at === 'gmail'
          ? { googleClientId: id, ...(secret && { googleClientSecret: secret }) }
          : { microsoftClientId: id },
      )
    },
    async password(address, password) {
      const id = ownerOf(address)?.id
      if (id) await engine.updatePassword(id, password)
      await loadAccounts()
    },
    domain: (name) => engine.cloudflare(name),
    connect: (domain) => engine.cloudflareConnect(domain),
    domainKey: (domain, key) => engine.cloudflareKey(domain, key),
    async make({ address, lands, send }) {
      const accountId = idOf(lands)
      // It is there already, and now one wants to write from it too.
      const old = known.accounts
        .find((one) => one.id === accountId)
        ?.aliases.find((one) => one.address === address && one.by)
      if (old && send) {
        await engine.sendFrom(accountId, address, true)
        await loadAccounts()
        return ''
      }
      const { state, note } = await engine.makeAddress({ address, accountId, send })
      await loadAccounts()
      return state === 'confirm'
        ? `Cloudflare has sent a mail to ${lands}. Say yes in it, then ${address} works`
        : note && `${address} is ready. ${note}`
    },
    async sends(owner, address, on) {
      await engine.sendFrom(idOf(owner), address, on)
      await loadAccounts()
    },
    async makeOwn(address) {
      const { state, note } = await engine.makeMailbox(address)
      await loadAccounts()
      return state === 'key' ? { key: note, note: '' } : { key: '', note }
    },
    async dropOwn(address) {
      await engine.dropMailbox(idOf(address))
      await loadAccounts()
    },
    async drop(owner, address) {
      await engine.dropAddress(idOf(owner), address)
      await loadAccounts()
    },
  },
  license: async (key) => {
    if (key) await engine.activateLicense(key)
    else await engine.removeLicense()
    await loadLicense()
  },
  trial: async () => {
    await engine.startTrial()
    await loadLicense()
  },
  async moreComputers(count) {
    bridge.openExternal(await engine.buyComputers(count))
  },
  key: (cloud, key) => (key ? engine.saveKey(cloud, key) : engine.removeKey(cloud)),
  pull: (name) => void (name ? engine.pullModel(name) : engine.stopPull()).catch(fails),
  apps(which) {
    void (async () => {
      const { command, args, problem } = await engine.ai()
      if (problem) throw new Error(problem)
      const quoted = [command, ...args].map((one) => (/[\s"]/.test(one) ? `"${one}"` : one))
      await bridge.copy(
        which === 'code'
          ? `claude mcp add keni-mail -- ${quoted.join(' ')}`
          : JSON.stringify({ mcpServers: { 'keni-mail': { command, args } } }, null, 2),
      )
      desk.say({ text: which === 'code' ? 'Command copied' : 'Setup copied', icon: 'check' })
    })().catch(fails)
  },
  lookApps,
  async connectApp(id, on) {
    await engine.connectApp(id, on)
    await lookApps()
  },
  servers: {
    check: async (id) => {
      await settled()
      return engine.checkServer(id)
    },
    signIn: (id) => engine.signInServer(id),
    key: (id, key) => engine.keyServer(id, key),
  },
  answerAsk(id, yes) {
    gate.save({ asks: gate.get().asks.filter((one) => one.id !== id) })
    void engine.answerAsk(id, yes).catch(fails)
  },
  answerSignIn(id, yes, hidden) {
    gate.save({ signIns: gate.get().signIns.filter((one) => one.id !== id) })
    void engine
      .answerSignIn(
        id,
        yes,
        hidden.map((address) => ownerOf(address)?.id ?? 0),
      )
      .catch(fails)
  },
  text(what) {
    if (typeof what === 'object') bridge.spell(what.word)
    else bridge.edit(what === 'all' ? 'selectAll' : what)
  },
  update: () => bridge.installUpdate(),
  phone: {
    code: () => engine.phoneCode(),
    answer: (yes) => void engine.answerPhone(yes),
    close: () => void engine.closePhone(),
  },
}

/** Brings a mail from outside onto the page: a notification that was clicked, or another window. */
export const openThread = (id: string) => desk.open(id)

async function lookApps() {
  aiApps.save({ all: await engine.aiApps() })
}

export function hear() {
  let wants = settings.get().customs
  settings.listen(() => {
    const { customs } = settings.get()
    if (customs === wants) return
    wants = customs
    refresh()
  })
  onEngine((event: EngineEvent) => {
    // The main window says what happens. A single mail only keeps itself up to date.
    if (alone && ['did', 'notify', 'asks', 'signins', 'chat'].includes(event.type)) return
    if (event.type === 'changed') {
      related.clear()
      if (!isTyping()) void loadAccounts().catch(() => {})
      refresh(30)
    }
    if (event.type === 'accounts') {
      void loadAccounts()
        .then(() => refresh())
        .catch(fails)
    }
    if (event.type === 'settings' && !isTyping()) void loadSettings().catch(fails)
    if (event.type === 'labels' && !isTyping()) void loadLabels().catch(fails)
    if (event.type === 'rules' && !isTyping()) void loadRules().catch(fails)
    if (event.type === 'templates' && !isTyping()) void loadTemplates().catch(fails)
    if (event.type === 'phone') phone.save({ state: event.state, device: event.device })
    if (event.type === 'license') void loadLicense().catch(fails)
    if (event.type === 'apps') void lookApps().catch(fails)
    if (event.type === 'local') showMind(event.info)
    if (event.type === 'chat') showChat(event.chat)
    if (event.type === 'asks') void engine.asks().then((asks) => gate.save({ asks }), fails)
    if (event.type === 'signins')
      void engine.signIns().then((signIns) => gate.save({ signIns }), fails)
    if (event.type === 'did') {
      const { text, undo, draftId, wait } = event
      desk.say({
        text,
        icon: 'ask',
        ...(wait && { stay: wait }),
        ...(undo && { label: 'Undo', run: () => void engine.undoAi(undo).catch(fails) }),
        ...(draftId && {
          label: wait ? 'Undo' : 'Open',
          run: () => desk.open(`d${draftId}`),
        }),
      })
    }
    if (event.type === 'notify' && document.hasFocus()) {
      const { threadId, accountId, title, body, snippet, logo } = event
      const open = opened.get().id
      if (open && all.get(open)?.thread === threadId) return
      tell({
        id: threadId || 'many',
        ...(threadId && { thread: threadId }),
        accountId,
        account: addressAt(accountId),
        who: title,
        subject: body,
        text: snippet,
        at: Date.now(),
        kind: 'important',
        place: 'inbox',
        unread: true,
        starred: false,
        count: 1,
        files: [],
        big: false,
        logo,
        verdict: 'ok',
      })
      // So one can put it away right from the card.
      if (threadId && !all.has(threadId)) void fetchMail(threadId).catch(() => {})
    }
    if (event.type === 'sent') {
      const { draftId, ok, error, note, later } = event
      const it = pending.get(draftId)
      if (ok) {
        if (note) desk.say({ text: note, icon: 'help', stay: 20_000 })
        // What is shown until then goes in the same moment as the real one comes.
        void (it?.thread ? loadTalk(it.thread) : Promise.resolve()).finally(() => {
          pending.delete(draftId)
          refresh()
        })
        return
      }
      pending.delete(draftId)
      if (later) desk.say({ text: `${error} It goes out by itself later.`, icon: 'schedule' })
      else
        desk.say({
          text: `Not sent. ${error}`,
          icon: 'help',
          stay: 20_000,
          label: 'Open',
          run: () => desk.open(`d${draftId}`),
        })
      refresh()
    }
  })
}

/** Everything the first picture needs, in one go. */
export async function first(account: string, sort: Where['sort']) {
  now = { account, box: 'Inbox', query: undefined, sort }
  await Promise.all([load(now), loadCounts(account), loadDrafts()])
  show()
}

/** What is probably looked at next, once the page has nothing else to do. */
export async function warm(boxes: string[]) {
  meet(await engine.contacts(0, ''))
  for (const box of boxes) {
    const at: Where = { ...now, box, query: undefined }
    if (!lists.has(nameOfList(at))) await load(at)
  }
}
