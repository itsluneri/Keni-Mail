import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import type { McpServer } from '@modelcontextprotocol/server'
import * as z from 'zod'
import { Store, type Incoming } from '../src/engine/db.ts'
import { createGate, type Caller } from '../src/engine/gate.ts'
import { readHead } from '../src/engine/spam.ts'
import { addTools, further, type Kit } from '../src/engine/tools.ts'
import type { Action, EngineApi, EngineEvent } from '../src/shared/types.ts'

// What an AI app gets to see has to add up: every mail once, and nothing called done that isn't.

const server = { host: '127.0.0.1', port: 1, security: 'none' } as const
const START = Date.UTC(2026, 0, 1)
const HEAD = readHead({}, null)
const open: (() => Promise<void>)[] = []
after(async () => {
  for (const close of open) await close()
})

type Given = Partial<Omit<Incoming, 'from'>> & { name?: string; thread?: string }

/** The tools on a real store, with a mail server that only does what a test says. */
async function bench(emails = ['leni@keni.test'], hold = 0) {
  const dir = await mkdtemp(join(tmpdir(), 'keni-bridge-'))
  const store = new Store(join(dir, 'mail.db'))
  const events: EngineEvent[] = []
  let uid = 0
  const accounts = emails.map((email) => {
    store.addAccount({
      email,
      name: 'Leni',
      provider: 'custom',
      auth: 'password',
      username: email,
      secret: '',
      imap: server,
      smtp: server,
    })
    const { id } = store.accounts().find((one) => one.email === email)!
    store.setFolders(id, [
      { path: 'INBOX', name: 'Inbox', role: 'inbox' },
      { path: 'Trash', name: 'Trash', role: 'trash' },
      { path: 'Archive', name: 'Archive', role: 'archive' },
    ])
    for (const one of store.folders(id)) store.saveFolder(one.id, { low_uid: 1, complete: 1 })
    return id
  })
  const put = (accountId: number, folder: 'inbox' | 'trash', list: Given[]) =>
    store.transaction(() => {
      for (const { name = 'Shop', thread = '', ...one } of list) {
        uid++
        store.insert(accountId, store.role(accountId, folder)!.id, {
          uid,
          messageId: `<m${uid}@example.com>`,
          refs: thread ? [thread] : [],
          threadKey: '',
          subject: `Mail ${uid}`,
          from: { name, address: `${name.toLowerCase()}@example.com` },
          to: [],
          cc: [],
          replyTo: [],
          date: START + uid * 1000,
          seen: true,
          starred: false,
          answered: false,
          draft: false,
          category: 'important',
          sorted: 'important',
          mine: false,
          sent: false,
          unsubscribe: '',
          structure: { files: [] } as never,
          head: HEAD,
          ...one,
        })
      }
    })
  store.setSettings({ ai: true, aiMay: { ...store.settings().aiMay, delete: 'on', sort: 'on' } })
  /** Older mail that is still on the server. */
  let older: (() => void)[] = []
  const api = {
    accounts: () => accounts.map((id) => ({ id, state: 'ready', error: '' })),
    threads: (...[id, view, limit, sort, only, part]: Parameters<EngineApi['threads']>) => {
      const page = store.threads(id, view, limit, sort, undefined, only, part)
      return { ...page, more: page.more || older.length > 0, waiting: older.length > 0 }
    },
    older: async () => {
      const next = older.shift()
      next?.()
      return !!next
    },
    act: (ids: string[], action: Action) => store.act(ids, action).undo,
    undo: (token: Parameters<Store['undo']>[0]) => store.undo(token).missed,
  } as unknown as EngineApi
  const gate = createGate({
    settings: () => store.settings(),
    emit: (one) => events.push(one),
    wait: 100,
  })
  const undos: (() => unknown)[] = []
  const kit: Kit = {
    store,
    api,
    gate,
    hold,
    downloads: dir,
    whole: async (accountId, id) => store.thread(accountId, id),
    file: async () => '',
    busy: () => false,
    did: (_who, _text, more) => void (more?.undo && undos.push(more.undo)),
    undoLast: () => ({ text: 'it', missed: Number(undos.pop()?.() ?? 0) }),
  }
  const caller: Caller = { id: 1, name: 'App' }
  const tools = new Map<string, (args: object) => Promise<{ bad: boolean; text: string }>>()
  const fake = {
    registerTool(
      name: string,
      { inputSchema }: { inputSchema: z.ZodObject },
      run: (
        args: object,
        context: unknown,
      ) => Promise<{ isError?: boolean; content: { text: string }[] }>,
    ) {
      tools.set(name, async (args) => {
        const { isError, content } = await run(inputSchema.parse(args), {})
        return { bad: !!isError, text: content[0]!.text }
      })
      return { enabled: true, update() {} }
    },
  }
  addTools(fake as unknown as McpServer, kit, () => ({ ...caller }))
  open.push(async () => {
    // Questions nobody has answered would keep the test alive.
    for (const id of [1, 2]) gate.leave({ ...caller, id })
    store.close()
    await rm(dir, { recursive: true, force: true })
  })
  const call = async (name: string, args: object = {}) => {
    const { bad, text } = await tools.get(name)!(args)
    assert.equal(bad, false, text)
    return JSON.parse(text) as Record<string, any>
  }
  /** Follows every next_cursor until there is none. */
  async function everything(args: object, each?: (page: number) => void) {
    const ids: string[] = []
    let cursor: string | undefined
    let last: Record<string, any> = {}
    for (let page = 0; page < 500; page++) {
      last = await call('list_mail', { limit: 200, ...args, ...(cursor && { cursor }) })
      ids.push(...last.mails.map((one: { id: string }) => one.id))
      cursor = last.next_cursor
      if (!cursor) return { ids, last }
      each?.(page)
    }
    throw new Error('It never ends.')
  }
  return {
    store,
    accounts,
    events,
    gate,
    caller,
    put,
    call,
    raw: (name: string, args: object) => tools.get(name)!(args),
    everything,
    later: (list: (() => void)[]) => (older = list),
    async asked() {
      while (!gate.list().length) await new Promise((done) => setTimeout(done, 2))
      return gate.list()[0]!
    },
    /** The server takes moves, `many` of them. */
    serve(accountId: number, many = Infinity) {
      const rows = store.dirty(accountId).slice(0, many)
      for (const row of rows) store.pushedMove(row.id, row.folder_id!, ++uid)
      return rows.length
    },
  }
}

const once = (ids: string[]) => assert.equal(new Set(ids).size, ids.length, 'nothing twice')

test('every unread conversation can be reached, not only those among the newest', async () => {
  const one = await bench()
  const [id] = one.accounts as [number]
  // 2,758 conversations, 2,106 of them unread, and 738 of those among the newest 1,000.
  one.put(
    id,
    'inbox',
    Array.from({ length: 2758 }, (_, n) => ({ seen: n < 1758 ? n >= 1368 : n - 1758 >= 738 })),
  )
  const { ids, last } = await one.everything({ unread_only: true })
  once(ids)
  assert.equal(ids.length, 2106)
  assert.equal(last.total, 2106)
  const jump = await one.call('list_mail', { unread_only: true, offset: 738, limit: 10 })
  assert.equal(jump.mails.length, 10)
  // The newest mail is read, an earlier one in the same conversation isn't.
  one.put(id, 'inbox', [
    { messageId: '<talk@example.com>', seen: false },
    { thread: '<talk@example.com>', seen: true },
  ])
  assert.equal((await one.everything({ unread_only: true })).ids.length, 2107)
})

test('a long mailbox with equal dates can be read to its end', async () => {
  const one = await bench()
  const [id] = one.accounts as [number]
  one.put(
    id,
    'inbox',
    Array.from({ length: 6926 }, (_, n) => ({ date: START + Math.floor(n / 70) * 1000 })),
  )
  const { ids } = await one.everything({})
  once(ids)
  assert.equal(ids.length, 6926)
  const deep = await one.call('list_mail', { offset: 6900, limit: 50 })
  assert.equal(deep.mails.length, 26)
  assert.equal(deep.next_cursor, undefined)
  assert.match((await one.raw('list_mail', { cursor: 'nonsense' })).text, /not from here/)
})

test('new and older mail that comes in on the way doesn’t shift anything', async () => {
  const one = await bench(['leni@keni.test', 'studio@keni.test'])
  const [a, b] = one.accounts as [number, number]
  const some = (from: number, n: number) =>
    Array.from({ length: n }, (_, i) => ({ date: START + (from + i) * 1000 }))
  one.put(a, 'inbox', some(5000, 500))
  one.put(b, 'inbox', some(5200, 500))
  one.later([3000, 2000, 1000].map((from) => () => one.put(a, 'inbox', some(from, 300))))
  const first = await one.call('list_mail', { limit: 10 })
  assert.match(first.incomplete, /still on the server/)
  const { ids, last } = await one.everything({}, (page) => {
    if (page < 3) one.put(b, 'inbox', some(90_000 + page, 1))
  })
  once(ids)
  assert.equal(ids.length, 1900)
  assert.equal(last.incomplete, undefined)
})

test('a cursor that was cut short goes on right there', async () => {
  const one = await bench()
  one.put(
    one.accounts[0]!,
    'inbox',
    Array.from({ length: 50 }, () => ({})),
  )
  const first = await one.call('list_mail', { limit: 10 })
  const all = await one.call('list_mail', { limit: 10, cursor: first.next_cursor })
  const rest = await one.call('list_mail', { limit: 6, cursor: further(first.next_cursor, 4) })
  assert.deepEqual(
    rest.mails.map((it: { id: string }) => it.id),
    all.mails.slice(4).map((it: { id: string }) => it.id),
  )
})

test('moved is only what the server has taken', async () => {
  const one = await bench()
  const [id] = one.accounts as [number]
  one.put(
    id,
    'inbox',
    Array.from({ length: 227 }, () => ({})),
  )
  const { ids } = await one.everything({})
  const said = await one.call('trash_mail', { ids })
  assert.deepEqual(
    [said.requested, said.confirmed_by_server, said.waiting_for_server, said.finished],
    [227, 0, 227, false],
  )
  assert.doesNotMatch(said.result, /moved to Trash/)
  const check = () => one.call('check_change', { operation_id: said.operation_id })

  // The server has moved a hundred. The answer got lost, and they can't be seen anywhere yet.
  const lost = one.store.dirty(id).slice(0, 100)
  const gone = lost.map((row) => one.store.threadsOf([row.id])).flatMap((set) => [...set])
  const kept = lost.map((row) => row.srv_uid)
  one.store.vanish(one.store.role(id, 'inbox')!.id, kept)
  const gap = await check()
  assert.deepEqual([gap.not_visible_right_now, gap.waiting_for_server], [100, 127])
  assert.equal(gap.finished, false)
  // Trying again in that gap neither fails for all nor pretends anything.
  const only = await one.raw('trash_mail', { ids: gone.slice(0, 3) })
  assert.equal(only.bad, true)
  assert.match(only.text, /on the way/)
  const mixed = await one.call('trash_mail', {
    ids: [gone[0], ids.find((it) => !gone.includes(it))!, 'x'],
  })
  assert.deepEqual(mixed.still_moving_from_before, [gone[0]])
  assert.deepEqual(mixed.not_found, ['x'])
  assert.equal(mixed.already_there, 1)

  // They show up in Trash, with the same ids. The server takes the rest.
  one.put(
    id,
    'trash',
    lost.map((row) => ({ messageId: `<m${row.srv_uid}@example.com>` })),
  )
  assert.equal(one.serve(id), 127)
  const end = await check()
  assert.deepEqual([end.confirmed_by_server, end.finished], [227, true])

  const again = await one.call('trash_mail', { ids })
  assert.deepEqual([again.already_there, again.confirmed_by_server], [227, 0])
  assert.doesNotMatch(again.result, /moved to Trash/)
  assert.equal(one.store.dirty(id).length, 0, 'nothing is moved twice')
})

test('a refusal reaches the AI, also after it connects again, and nobody else', async () => {
  const one = await bench()
  const [id] = one.accounts as [number]
  one.put(id, 'inbox', [{}, {}, {}])
  const { ids } = await one.everything({})
  const { operation_id } = await one.call('trash_mail', { ids })
  one.serve(id, 1)
  one.store.putBack(one.store.dirty(id).map((row) => row.id))
  one.caller.id = 2
  const end = await one.call('check_change', { operation_id })
  assert.deepEqual([end.confirmed_by_server, end.refused_by_server], [1, 2])
  assert.equal(end.refused_by_server_ids.length, 2)
  assert.match(end.next, /said no/)
  assert.equal((await one.everything({})).ids.length, 2)
  one.caller.name = 'Other'
  assert.equal((await one.raw('check_change', { operation_id })).bad, true)
})

test('deleting for good asks every time, also when deleting is allowed', async () => {
  const one = await bench()
  const [id] = one.accounts as [number]
  one.put(id, 'trash', [{}])
  const { ids } = await one.everything({ mailbox: 'trash' })
  const said = await one.call('delete_forever', { ids })
  assert.equal(said.status, 'waiting_for_the_user')
  assert.equal((await one.everything({ mailbox: 'trash' })).ids.length, 1)
  one.gate.answer(one.gate.list()[0]!.id, false)
  assert.match((await one.raw('check_request', { request_id: said.request_id })).text, /said no/)
  assert.equal((await one.everything({ mailbox: 'trash' })).ids.length, 1)
  const yes = one.call('delete_forever', { ids })
  one.gate.answer((await one.asked()).id, true)
  const now = await yes
  assert.equal(now.waiting_for_server, 1)
  one.store.pushedDelete(one.store.dirty(id).map((row) => row.id))
  const end = await one.call('check_change', { operation_id: now.operation_id })
  assert.equal(end.confirmed_by_server, 1)
})

test('after a yes that takes long, it says so instead of asking again', async () => {
  const one = await bench(['leni@keni.test'], 1000)
  const [id] = one.accounts as [number]
  one.put(id, 'trash', [{}])
  const { ids } = await one.everything({ mailbox: 'trash' })
  const first = one.call('delete_forever', { ids })
  one.gate.answer((await one.asked()).id, true)
  const said = await first
  assert.equal(said.status, 'in_progress')
  one.store.pushedDelete(one.store.dirty(id).map((row) => row.id))
  let end = await one.call('check_request', { request_id: said.request_id })
  if (end.status) end = await one.call('check_request', { request_id: said.request_id })
  assert.equal(end.confirmed_by_server, 1)
})

test('the question before many sums up what is in there', async () => {
  const one = await bench()
  const [id] = one.accounts as [number]
  one.store.setSettings({ aiMay: { ...one.store.settings().aiMay, delete: 'ask' } })
  one.put(id, 'inbox', [
    ...Array.from({ length: 20 }, () => ({ name: 'Shop' })),
    { name: 'Nora', starred: true },
  ])
  const { ids } = await one.everything({})
  await one.call('trash_mail', { ids })
  const lines = one.gate.list()[0]!.lines
  assert.match(lines[0]!, /^20× Shop: /)
  assert.ok(lines.some((it) => it.startsWith('1× Nora')))
  assert.match(lines.at(-1)!, /1 starred/)
})

test('undo finds mail again that got another row, and says what it can’t find', async () => {
  const one = await bench()
  const [id] = one.accounts as [number]
  one.put(id, 'inbox', [{}, {}])
  const { ids } = await one.everything({})
  const rows = () => one.store.dirty(id)
  await one.call('trash_mail', { ids })
  const [moved] = rows()
  one.store.vanish(
    one.store.role(id, 'inbox')!.id,
    rows().map((row) => row.srv_uid),
  )
  one.put(id, 'trash', [{ messageId: `<m${moved!.srv_uid}@example.com>` }])
  const said = await one.call('undo_last_change')
  assert.equal(said.not_brought_back, 1)
  assert.equal((await one.everything({})).ids.length, 1)
})

test('two accounts that are one mailbox say so', async () => {
  const one = await bench(['a@keni.test', 'b@keni.test', 'c@keni.test'])
  const [a, b, c] = one.accounts as [number, number, number]
  const same = Array.from({ length: 30 }, (_, n) => ({
    messageId: `<s${n}@example.com>`,
    uid: 900 + n,
  }))
  one.put(a, 'inbox', same)
  one.put(b, 'inbox', same)
  one.put(
    c,
    'inbox',
    Array.from({ length: 30 }, () => ({})),
  )
  const { accounts } = await one.call('list_accounts')
  assert.deepEqual(
    accounts.map((it: { same_mailbox_as?: string }) => it.same_mailbox_as),
    [undefined, 'a@keni.test', undefined],
  )
})
