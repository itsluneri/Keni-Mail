import { ACCOUNTS, CODES, LATER, SEEDS, type Seed } from './letters.ts'
import { nameOf } from './people.ts'
import { guess } from './providers.ts'
import { signed } from './quote.ts'
import { readQuery } from './query.ts'
import { asked, codeIn, wants } from './sense.ts'
import type { MailSource } from './source.ts'
import type {
  Action,
  Address,
  Draft,
  Message,
  Role,
  Scope,
  Sorted,
  Task,
  ThreadRow,
  View,
} from './types.ts'

const MINUTE = 60_000
const DAY = 1440 * MINUTE
/** An unanswered mail comes back after this long. */
const FOLLOW = 3 * DAY

type Held = {
  id: string
  accountId: number
  category: Sorted
  role: Role
  starred: boolean
  snoozed: number
  done: number
  list: '' | 'on' | 'left'
  subject: string
  messages: Message[]
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
const flat = (text: string) => text.replace(/\s+/g, ' ').trim()

/** Made-up mail that lives in memory and starts over with the app. */
export function demoSource(): MailSource {
  const watchers = new Set<() => void>()
  const listeners = new Set<(row: ThreadRow) => void>()
  let tried = 0
  const later = [...LATER]
  const drafts = new Map<string, Draft>()
  let made = 0
  let owned = ACCOUNTS.map((one) => ({ ...one }))
  let first = true

  const tell = () => watchers.forEach((one) => one())
  const me = (accountId: number): Address => {
    const { name, email } = owned.find((one) => one.id === accountId) ?? owned[0]!
    return { name, address: email }
  }

  function plant(seed: Seed): Held {
    const now = Date.now()
    const accountId = seed.account ?? 1
    const id = `t${++made}`
    const [name, address] = seed.who
    const them = { name, address }
    return {
      id,
      accountId,
      category: seed.sort ?? 'important',
      role: seed.role ?? 'inbox',
      starred: !!seed.starred,
      snoozed: seed.snoozed ? now + seed.snoozed * 60 * MINUTE : 0,
      done: seed.done ? now : 0,
      list: seed.list ? 'on' : '',
      subject: seed.subject,
      messages: seed.mails.map((mail, n) => ({
        id: `${id}-${n}`,
        from: mail.me ? me(accountId) : them,
        to: [mail.me ? them : me(accountId)],
        cc: [],
        date: now - mail.ago * MINUTE,
        mine: !!mail.me,
        unread: !!mail.unread,
        text: mail.text,
        attachments: (mail.files ?? []).map((file, i) => ({ ...file, id: `${id}-${n}-${i}` })),
      })),
    }
  }

  let held = SEEDS.map(plant)

  const last = (one: Held) => one.messages[one.messages.length - 1]!
  const asleep = (one: Held) => one.snoozed > Date.now()

  function taskOf(one: Held): Task | null {
    if (one.done || one.category !== 'important' || one.role === 'junk' || one.role === 'trash')
      return null
    const mail = last(one)
    const want = wants(one.subject, mail.text)
    if (!want) return null
    const until = mail.date + FOLLOW
    const kind = !mail.mine ? 'answer' : until < Date.now() ? 'follow' : 'wait'
    if (kind === 'answer' && one.role === 'archive') return null
    return {
      kind,
      high: kind === 'answer' && want > 1,
      since: mail.date,
      until,
      asks: asked(mail.text),
    }
  }

  function row(one: Held): ThreadRow {
    const mail = last(one)
    const them = [...one.messages].reverse().find((each) => !each.mine)
    const who = them?.from ?? mail.to[0] ?? me(one.accountId)
    return {
      id: one.id,
      accountId: one.accountId,
      sender: nameOf(who),
      mine: !them,
      address: who.address,
      subject: one.subject || 'No subject',
      snippet: flat(mail.text),
      date: mail.date,
      unread: one.messages.some((each) => each.unread),
      starred: one.starred,
      files: one.messages.some((each) => each.attachments.length > 0),
      count: one.messages.length,
      category: one.category,
      role: one.role,
      snoozed: asleep(one) ? one.snoozed : 0,
      task: taskOf(one),
      code: !mail.mine && Date.now() - mail.date < DAY ? codeIn(one.subject, mail.text) : '',
    }
  }

  const draftRow = (draft: Draft): ThreadRow => ({
    id: draft.id,
    accountId: draft.accountId,
    sender: draft.to.map(nameOf).join(', ') || 'Nobody yet',
    mine: true,
    address: draft.to[0]?.address ?? '',
    subject: draft.subject || 'No subject',
    snippet: flat(draft.text),
    date: draft.updated,
    unread: false,
    starred: false,
    files: draft.files.length > 0,
    count: 1,
    category: 'important',
    role: 'drafts',
    snoozed: 0,
    task: null,
    code: '',
  })

  const inside = (scope: Scope) => held.filter((one) => !scope || one.accountId === scope)
  const byDate = (rows: ThreadRow[]) => rows.sort((a, b) => b.date - a.date)

  function shows(one: Held, view: View) {
    const gone = one.role === 'trash' || one.role === 'junk'
    if (view === 'snoozed') return asleep(one)
    if (view === 'starred') return one.starred && !gone
    if (view === 'sent') return !gone && one.messages.some((each) => each.mine)
    if (view === 'inbox')
      return one.role === 'inbox' && !asleep(one) && one.messages.some((each) => !each.mine)
    return one.role === view
  }

  /** Changes some conversations and gives back a way to undo it. */
  function change(ids: string[], edit: (one: Held) => Held) {
    const before = new Map(held.filter((one) => ids.includes(one.id)).map((one) => [one.id, one]))
    held = held.map((one) => (before.has(one.id) ? edit(one) : one))
    tell()
    return async () => {
      held = held.map((one) => before.get(one.id) ?? one)
      tell()
    }
  }

  const reading = (one: Held, unread: boolean): Held => ({
    ...one,
    messages: one.messages.map((mail, n) => ({
      ...mail,
      unread: unread && !mail.mine && n === one.messages.length - 1,
    })),
  })

  const EDITS: Record<Action, (one: Held) => Held> = {
    archive: (one) => ({ ...one, role: 'archive', snoozed: 0 }),
    trash: (one) => ({ ...one, role: 'trash', snoozed: 0 }),
    junk: (one) => ({ ...one, role: 'junk', snoozed: 0 }),
    inbox: (one) => ({ ...one, role: 'inbox', snoozed: 0 }),
    read: (one) => reading(one, false),
    unread: (one) => reading(one, true),
    star: (one) => ({ ...one, starred: true }),
    unstar: (one) => ({ ...one, starred: false }),
    done: (one) => ({ ...one, done: Date.now() }),
    undone: (one) => ({ ...one, done: 0 }),
  }

  // Snoozed mail comes back by itself.
  setInterval(() => {
    const now = Date.now()
    if (!held.some((one) => one.snoozed && one.snoozed <= now)) return
    held = held.map((one) => (one.snoozed && one.snoozed <= now ? { ...one, snoozed: 0 } : one))
    tell()
  }, 15_000)

  return {
    demo: true,

    async accounts() {
      return owned.map((one) => ({
        ...one,
        unread: held.filter(
          (each) => each.accountId === one.id && shows(each, 'inbox') && row(each).unread,
        ).length,
      }))
    },

    async discover(email) {
      await wait(700)
      return guess(email)
    },

    // Nothing is checked, and a password is never even asked for.
    async addAccount({ email, name }) {
      await wait(900)
      const id = Math.max(0, ...owned.map((one) => one.id)) + 1
      owned = [...owned, { id, email, name, signature: name }]
      tell()
      return id
    },

    async editAccount(id, patch) {
      owned = owned.map((one) => (one.id === id ? { ...one, ...patch } : one))
      tell()
    },

    async removeAccount(id) {
      owned = owned.filter((one) => one.id !== id)
      held = held.filter((one) => one.accountId !== id)
      for (const [key, one] of drafts) if (one.accountId === id) drafts.delete(key)
      tell()
    },

    async list(scope, view) {
      // Real mail takes a moment too, and the loading state should be seen.
      if (first) await wait(250)
      first = false
      if (view === 'drafts')
        return byDate(
          [...drafts.values()].filter((one) => !scope || one.accountId === scope).map(draftRow),
        )
      const rows = inside(scope)
        .filter((one) => shows(one, view))
        .map(row)
      return view === 'snoozed' ? rows.sort((a, b) => a.snoozed - b.snoozed) : byDate(rows)
    },

    async shelves(scope) {
      const rows = byDate(inside(scope).map(row))
      const open = rows.filter((one) => one.task && !one.snoozed)
      const rank = ({ task }: ThreadRow) => (task?.high ? 0 : task?.kind === 'answer' ? 1 : 2)
      return {
        needs: open.filter((one) => one.task?.kind !== 'wait').sort((a, b) => rank(a) - rank(b)),
        waits: open.filter((one) => one.task?.kind === 'wait'),
        snoozed: rows.filter((one) => one.snoozed).sort((a, b) => a.snoozed - b.snoozed),
        done: rows.filter((one) => held.find((each) => each.id === one.id)?.done),
      }
    },

    async counts(scope) {
      const rows = inside(scope).map((one) => ({ one, row: row(one) }))
      return {
        unread: rows.filter(({ one, row }) => shows(one, 'inbox') && row.unread).length,
        needs: rows.filter(({ row }) => row.task && row.task.kind !== 'wait' && !row.snoozed)
          .length,
        drafts: [...drafts.values()].filter((one) => !scope || one.accountId === scope).length,
        junk: rows.filter(({ one }) => one.role === 'junk').length,
      }
    },

    async search(scope, text) {
      const query = readQuery(text)
      const has = (hay: string, needles: string[]) =>
        needles.every((one) => hay.toLowerCase().includes(one.toLowerCase()))
      const who = (some: Address[]) => some.map((one) => `${one.name} ${one.address}`).join(' ')
      return byDate(
        inside(scope)
          .filter((one) => {
            if (one.role === 'junk' || one.role === 'trash') return false
            const mails = one.messages
            const files = mails.flatMap((mail) => mail.attachments)
            const all = `${one.subject} ${who(mails.flatMap((mail) => [mail.from, ...mail.to]))} ${mails.map((mail) => mail.text).join(' ')} ${files.map((file) => file.name).join(' ')}`
            const at = last(one).date
            return (
              has(all, query.words) &&
              has(who(mails.map((mail) => mail.from)), query.from) &&
              has(who(mails.flatMap((mail) => mail.to)), query.to) &&
              has(one.subject, query.subject) &&
              has(files.map((file) => file.name).join(' '), query.names) &&
              (!query.files || files.length > 0) &&
              (!query.unread || mails.some((mail) => mail.unread)) &&
              (!query.starred || one.starred) &&
              (!query.after || at >= query.after) &&
              (!query.before || at < query.before)
            )
          })
          .map(row),
      )
    },

    async thread(id) {
      const one = held.find((each) => each.id === id)
      if (!one) return null
      const { accountId, subject, starred, role, category, list, messages } = one
      return {
        id,
        accountId,
        subject: subject || 'No subject',
        starred,
        role,
        category,
        list,
        messages,
        snoozed: asleep(one) ? one.snoozed : 0,
        task: taskOf(one),
      }
    },

    async people(typed) {
      const known = new Map<string, Address>()
      const own = new Set(owned.map((one) => one.email))
      for (const one of held) {
        if (one.category !== 'important') continue
        for (const mail of one.messages)
          for (const who of [mail.from, ...mail.to])
            if (!own.has(who.address)) known.set(who.address, who)
      }
      const word = typed.trim().toLowerCase()
      return [...known.values()]
        .filter((one) => !word || `${one.name} ${one.address}`.toLowerCase().includes(word))
        .slice(0, 4)
    },

    act: async (ids, action) => {
      if (action === 'trash' && ids.some((id) => drafts.has(id))) {
        const gone = ids.flatMap((id) => drafts.get(id) ?? [])
        gone.forEach((one) => drafts.delete(one.id))
        const back = change(ids, EDITS.trash)
        return async () => {
          gone.forEach((one) => drafts.set(one.id, one))
          await back()
        }
      }
      return change(ids, EDITS[action])
    },
    snooze: async (ids, until) => change(ids, (one) => ({ ...one, snoozed: until })),

    async leave(id) {
      const from = held.find((one) => one.id === id)
      const address = from && last(from).from.address
      held = held.map((one) =>
        one.list && last(one).from.address === address ? { ...one, list: 'left' } : one,
      )
      tell()
    },

    draft: async (id) => drafts.get(id) ?? null,
    async save(draft) {
      drafts.set(draft.id, { ...draft, updated: Date.now() })
      tell()
    },
    async drop(id) {
      if (drafts.delete(id)) tell()
    },

    async send(draft) {
      const id = `m${++made}`
      const message: Message = {
        id,
        from: me(draft.accountId),
        to: draft.to,
        cc: draft.cc,
        date: Date.now(),
        mine: true,
        unread: false,
        text: signed(draft),
        attachments: draft.files.map(({ name, size, type }, n) => ({
          id: `${id}-${n}`,
          name,
          size,
          type,
        })),
      }
      drafts.delete(draft.id)
      const thread = held.find((one) => one.id === draft.threadId)
      if (thread)
        held = held.map((one) =>
          one === thread ? { ...one, done: 0, messages: [...one.messages, message] } : one,
        )
      else
        held = [
          ...held,
          {
            id: `t${++made}`,
            accountId: draft.accountId,
            category: 'important',
            role: 'sent',
            starred: false,
            snoozed: 0,
            done: 0,
            list: '',
            subject: draft.subject,
            messages: [message],
          },
        ]
      tell()
    },

    async sync() {
      await wait(900)
      const next = later.shift()
      if (!next) return 0
      const came = plant(next)
      held = [came, ...held]
      tell()
      listeners.forEach((one) => one(row(came)))
      return 1
    },

    async rehearse() {
      const [name, address, code] = CODES[tried++ % CODES.length]!
      const came = plant({
        who: [name, address],
        subject: 'Your sign-in code',
        sort: 'notifications',
        mails: [
          { ago: 0, unread: true, text: `Your code is ${code}.\n\nIt works for ten minutes.` },
        ],
      })
      held = [came, ...held]
      tell()
      return row(came)
    },

    arrivals(came) {
      listeners.add(came)
      return () => listeners.delete(came)
    },

    watch(changed) {
      watchers.add(changed)
      return () => watchers.delete(changed)
    },
  }
}
