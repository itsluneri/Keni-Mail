import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import type { EngineEvent, NewAccount } from '../src/shared/types.ts'

const ME = 'support@acme.test'
const KEY = 're_test_key'

type Mail = {
  id: string
  direction: 'inbound' | 'outbound'
  from: string
  to: string[]
  subject: string
  text: string
  html?: string
  message_id: string
  attachments: { id: string; filename: string; size: number }[]
  read: boolean
  received_at: string
}
type Thread = { id: string; folder: string; mails: Mail[] }

async function until(check: () => unknown, what: string, wait = 8000) {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > wait) assert.fail(`Timed out: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

let last = 0
const mail = (patch: Partial<Mail>): Mail => ({
  id: `mail-${++last}`,
  direction: 'inbound',
  from: 'Nora Lind <nora@example.com>',
  to: [ME],
  subject: 'Hello',
  text: 'A first mail.',
  message_id: `<${last}@example.com>`,
  attachments: [],
  read: false,
  received_at: new Date(Date.now() - 3_600_000 + last * 1000).toISOString(),
  ...patch,
})

async function fake(threads: Thread[]) {
  const calls: { method: string; path: string; body: Record<string, unknown> }[] = []
  let busy = 0
  const summary = (one: Thread) => {
    const newest = one.mails.at(-1)!
    return {
      id: one.id,
      subject: newest.subject,
      email_count: one.mails.length,
      read: one.mails.every((it) => it.read),
      received_at: newest.received_at,
      folder: one.folder,
    }
  }
  const server = createServer((request, response) => {
    let text = ''
    request.on('data', (part) => (text += part))
    request.on('end', () => {
      const send = (status: number, data?: unknown) => {
        response.writeHead(status, { 'content-type': 'application/json', 'ratelimit-reset': '1' })
        response.end(data === undefined ? '' : JSON.stringify(data))
      }
      const url = new URL(request.url ?? '', 'http://x')
      const [, root, box, kind, id, more, extra] = url.pathname.split('/')
      if (root === 'file') return response.end('the file')
      if (!request.headers['user-agent']) return send(403, { message: 'No user agent' })
      if (request.headers.authorization !== `Bearer ${KEY}`)
        return send(401, { name: 'invalid_api_key', message: 'API key is invalid' })
      if (busy > 0) {
        busy--
        return send(429, { message: 'Too many requests' })
      }
      const body = (text ? JSON.parse(text) : {}) as Record<string, unknown>
      calls.push({ method: request.method ?? '', path: url.pathname, body })
      if (root === 'emails')
        return send(200, { download_url: `http://${request.headers.host}/file/${id}` })
      if (!box)
        return send(200, {
          has_more: false,
          data: [{ id: 'box', email_address: ME, from_name: 'Acme Support' }],
        })
      const thread = threads.find((one) => one.id === id)
      if (kind === 'drafts' && !id) return send(201, { id: 'draft-1' })
      if (kind === 'drafts') {
        const draft = calls.findLast((one) => one.path.endsWith('/drafts'))!.body
        const home = threads.find((one) => one.id === draft['thread_id'])
        const sent = mail({
          direction: 'outbound',
          from: ME,
          to: draft['to'] as string[],
          subject: String(draft['subject']),
          text: String(draft['text']),
          read: true,
          received_at: new Date().toISOString(),
        })
        if (home) home.mails.push(sent)
        else threads.unshift({ id: `thread-new-${last}`, folder: 'sent', mails: [sent] })
        return send(200, { id: sent.id })
      }
      if (kind === 'threads' && !id) {
        const sorted = threads
          .map(summary)
          .sort((a, b) => b.received_at.localeCompare(a.received_at))
        const from = sorted.findIndex((one) => one.id === url.searchParams.get('after')) + 1
        return send(200, { data: sorted.slice(from, from + 2), has_more: from + 2 < sorted.length })
      }
      if (!thread) return send(404, { message: 'Thread not found' })
      if (more === 'emails' && !extra)
        return send(200, {
          has_more: false,
          data: thread.mails.map((one) => ({ cc: [], bcc: [], reply_to: [], html: null, ...one })),
        })
      if (request.method === 'PATCH') {
        if (typeof body['read'] === 'boolean')
          for (const one of thread.mails) one.read = body['read']
        if (typeof body['folder'] === 'string') thread.folder = body['folder']
        return send(200, {})
      }
      if (request.method === 'DELETE') {
        thread.folder = 'trash'
        return send(200, { deleted: true })
      }
      send(404, { message: 'Nothing here' })
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    base,
    calls,
    slow: (times: number) => (busy = times),
    stop: () => {
      server.closeAllConnections()
      return new Promise((done) => server.close(done))
    },
  }
}

const account = (patch: Partial<NewAccount> = {}): NewAccount => ({
  email: ME,
  name: 'Acme',
  provider: 'resend',
  username: ME,
  password: KEY,
  imap: { host: 'api.resend.com', port: 993, security: 'tls' },
  smtp: { host: 'api.resend.com', port: 993, security: 'tls' },
  ...patch,
})

async function setup(threads: Thread[]) {
  const resend = await fake(threads)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const opened: string[] = []
  const engine = await createEngine({
    shop: FREE,
    dir,
    encrypt: async (text) => text,
    decrypt: async (text) => text,
    openExternal: () => {},
    openPath: async (path) => void opened.push(path),
    emit: (event) => events.push(event),
    resend: resend.base,
  })
  const { api } = engine
  return {
    resend,
    dir,
    events,
    opened,
    api,
    list: (id: number, role: 'inbox' | 'sent' | 'archive' | 'trash' | 'junk') =>
      api.threads(id, { kind: 'role', role }, 50).rows,
    ready: () => until(() => api.accounts()[0]?.state === 'ready', 'sync'),
    async stop() {
      await engine.close()
      await resend.stop()
      await rm(dir, { recursive: true, force: true })
    },
  }
}

test('a Resend inbox becomes a normal account', async () => {
  const threads: Thread[] = [
    {
      id: 'thread-1',
      folder: 'inbox',
      mails: [
        mail({ text: 'Can you help me?', subject: 'Question' }),
        mail({
          direction: 'outbound',
          from: ME,
          to: ['nora@example.com'],
          text: 'Sure.',
          subject: 'Re: Question',
          read: true,
        }),
      ],
    },
    {
      id: 'thread-2',
      folder: 'inbox',
      mails: [
        mail({
          subject: 'Contract',
          html: '<p>See the file</p>',
          text: '',
          attachments: [{ id: 'file-1', filename: 'contract.pdf', size: 8 }],
        }),
      ],
    },
    { id: 'thread-3', folder: 'spam', mails: [mail({ subject: 'Win now' })] },
    { id: 'thread-4', folder: 'archive', mails: [mail({ subject: 'Old', read: true })] },
  ]
  const h = await setup(threads)
  await assert.rejects(h.api.addAccount(account({ password: 'wrong' })), /didn’t accept this API/)
  await assert.rejects(
    h.api.addAccount(account({ email: 'other@acme.test' })),
    /no inbox for other@acme.test/,
  )
  const id = await h.api.addAccount(account())
  await h.ready()
  assert.equal(h.api.accounts()[0]?.name, 'Acme Support')
  assert.deepEqual(
    h.list(id, 'inbox').map((row) => [row.subject, row.count, row.unread, row.attachments]),
    [
      ['Contract', 1, true, true],
      ['Question', 2, true, false],
    ],
  )
  assert.equal(h.list(id, 'junk')[0]?.subject, 'Win now')
  assert.equal(h.list(id, 'archive')[0]?.subject, 'Old')
  assert.equal(h.list(id, 'sent')[0]?.sender, 'To nora@example.com')
  assert.ok(!h.events.some((one) => one.type === 'notify'))

  const question = h.list(id, 'inbox')[1]!
  const thread = h.api.thread(id, question.id)!
  assert.deepEqual(
    thread.messages.map((one) => one.text),
    ['Can you help me?', 'Sure.'],
  )
  const contract = h.api.thread(id, h.list(id, 'inbox')[0]!.id)!
  assert.match(contract.messages[0]!.html, /See the file/)
  await h.api.openAttachment(contract.messages[0]!.attachments[0]!.id)
  assert.equal(await readFile(h.opened[0]!, 'utf8'), 'the file')

  h.api.act([question.id], 'read')
  await until(() => threads[0]!.mails.every((one) => one.read), 'read on the server')
  const undo = h.api.act([question.id], 'archive')
  await until(() => threads[0]!.folder === 'archive', 'archived on the server')
  h.api.undo(undo)
  await until(() => threads[0]!.folder === 'inbox', 'back in the inbox')
  h.api.act([question.id], 'trash')
  await until(() => threads[0]!.folder === 'trash', 'in the trash')
  await assert.rejects(h.api.addFolder(id, 'Work'), /no own folders/)
  await h.stop()
})

test('new Resend mail arrives, and changes made elsewhere show up', async () => {
  const threads: Thread[] = [
    { id: 'thread-1', folder: 'inbox', mails: [mail({ subject: 'First', read: true })] },
    { id: 'thread-2', folder: 'inbox', mails: [mail({ subject: 'Second', read: true })] },
    { id: 'thread-3', folder: 'inbox', mails: [mail({ subject: 'Third', read: true })] },
  ]
  const h = await setup(threads)
  const id = await h.api.addAccount(account())
  await h.ready()
  assert.equal(h.list(id, 'inbox').length, 3)
  h.api.setSettings({ notify: 'all' })
  threads[1]!.mails.push(
    mail({ subject: 'Re: Second', text: 'One more thing', received_at: new Date().toISOString() }),
  )
  h.resend.slow(1)
  h.api.sync(id)
  await until(() => h.events.some((one) => one.type === 'notify'), 'a notification')
  assert.equal(h.list(id, 'inbox')[0]?.count, 2)
  assert.equal(h.list(id, 'inbox')[0]?.unread, true)
  threads[1]!.mails.forEach((one) => (one.read = true))
  threads[1]!.folder = 'archive'
  await new Promise((done) => setTimeout(done, 200))
  h.api.sync(id)
  await until(() => h.list(id, 'archive').length === 1, 'moved from elsewhere')
  assert.equal(h.list(id, 'archive')[0]?.unread, false)
  assert.equal(h.list(id, 'inbox').length, 2)
  await h.stop()
})

test('a reply goes out through the Resend inbox and stays in its thread', async () => {
  const threads: Thread[] = [{ id: 'thread-1', folder: 'inbox', mails: [mail({})] }]
  const h = await setup(threads)
  const id = await h.api.addAccount(account())
  await h.ready()
  h.api.setSettings({ undoSeconds: 0 })
  const row = h.list(id, 'inbox')[0]!
  const message = h.api.thread(id, row.id)!.messages[0]!
  const file = join(h.dir, 'note.txt')
  await writeFile(file, 'a note')
  h.api.saveDraft({
    id: 'draft',
    accountId: id,
    to: [{ name: 'Nora "N" Lind', address: 'nora@example.com' }],
    cc: [],
    bcc: [{ name: '', address: 'boss@acme.test' }],
    subject: 'Re: Hello',
    html: '<div>Hi Nora</div>',
    quote: '',
    files: [{ name: 'note.txt', path: file, size: 6 }],
    inReplyTo: message.messageId,
    references: '',
    threadId: row.id,
    serverId: 0,
    state: 'draft',
    sendAt: 0,
    updated: 0,
    error: '',
  })
  h.api.send('draft', Date.now())
  await until(() => h.events.some((one) => one.type === 'sent'), 'sent')
  const sent = h.events.find((one) => one.type === 'sent')
  assert.deepEqual(sent, { type: 'sent', draftId: 'draft', ok: true, error: '' })
  const draft = h.resend.calls.find((one) => one.path.endsWith('/drafts'))!.body
  assert.deepEqual(draft['to'], ['"Nora N Lind" <nora@example.com>'])
  assert.deepEqual(draft['bcc'], ['boss@acme.test'])
  assert.equal(draft['thread_id'], 'thread-1')
  assert.match(String(draft['html']), /Hi Nora/)
  const [attached] = draft['attachments'] as { filename: string; content: string }[]
  assert.equal(Buffer.from(attached!.content, 'base64').toString(), 'a note')
  await until(() => h.list(id, 'inbox')[0]?.count === 2, 'the reply in the thread')
  await h.stop()
})
