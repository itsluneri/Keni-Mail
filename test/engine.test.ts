import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { Store } from '../src/engine/db.ts'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import type { Draft, EngineEvent, NewAccount, Sort } from '../src/shared/types.ts'
import { startImap, startSmtp, type Boxes } from './servers.ts'

const ME = 'leni@keni.test'
const PASS = 'test-password'
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000)

const boxes: Boxes = {
  INBOX: [
    {
      from: ['Nora Lind', 'nora@example.com'],
      subject: 'Re: Launch copy',
      text: 'Second line is better. Ship it.\n\nOn Mon, 21 Dec 2026 at 10:00, Leni <leni@keni.test> wrote:\n> Which one?',
      at: ago(10),
      id: '<b@example.com>',
      parents: ['<a@keni.test>'],
    },
    {
      from: ['The Weekly', 'hello@weekly.example'],
      subject: 'Issue 41',
      text: 'Five links worth your time.',
      html: '<h1>Issue 41</h1><p>Five links worth your&nbsp;time.</p>',
      at: ago(60),
      headers: { 'List-Unsubscribe': '<https://weekly.example/u/1>' },
    },
    {
      from: ['GitHub', 'notifications@github.com'],
      subject: '[keni-mail] Build passed',
      text: 'All checks have passed.',
      at: ago(90),
      headers: { 'List-ID': 'keni-mail <keni.github.com>', 'X-GitHub-Reason': 'author' },
    },
    {
      from: ['Unknown', 'someone@else.example'],
      to: 'team@keni.test',
      subject: 'Grüße aus München',
      text: 'Schöne Grüße, wir sehen uns im Café.',
      at: ago(120),
      flags: ['\\Seen'],
      files: [{ filename: 'plan.txt', content: 'the plan' }],
    },
  ],
  Sent: [
    {
      from: ['Leni', ME],
      to: 'nora@example.com',
      subject: 'Launch copy',
      text: 'Which one?',
      at: ago(30),
      id: '<a@keni.test>',
      flags: ['\\Seen'],
    },
  ],
}

type Harness = Awaited<ReturnType<typeof setup>>

async function setup(
  options: Parameters<typeof startImap>[3] = {},
  seed = boxes,
  extra: { leave?(link: string): Promise<boolean> } = {},
) {
  const imap = await startImap(ME, PASS, seed, options)
  const smtp = await startSmtp(ME, PASS)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const engine = await createEngine({
    shop: FREE,
    dir,
    encrypt: async (text) => Buffer.from(text).toString('base64'),
    decrypt: async (text) => Buffer.from(text, 'base64').toString(),
    openExternal: () => {},
    openPath: async () => {},
    emit: (event) => events.push(event),
    ...extra,
  })
  const account: NewAccount = {
    email: ME,
    name: 'Leni',
    provider: 'custom',
    username: ME,
    password: PASS,
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
  }
  return {
    imap,
    smtp,
    dir,
    events,
    engine,
    api: engine.api,
    account,
    async stop() {
      await engine.close()
      await Promise.all([imap.stop(), smtp.stop()])
      await rm(dir, { recursive: true, force: true })
    },
  }
}

async function until(check: () => unknown, label = 'that', ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  assert.fail(`Timed out: ${label}`)
}

const draftFor = (accountId: number, patch: Partial<Draft>): Draft => ({
  id: 'd1',
  accountId,
  to: [{ name: 'Nora Lind', address: 'nora@example.com' }],
  cc: [],
  bcc: [],
  subject: 'Hello',
  html: '<div>Hi Nora,</div>',
  quote: '',
  files: [],
  inReplyTo: '',
  references: '',
  threadId: '',
  serverId: 0,
  state: 'draft',
  sendAt: 0,
  updated: 0,
  error: '',
  ...patch,
})

let h: Harness
let id = 0
const ready = () => h.api.accounts()[0]?.state === 'ready'
const rows = (category: 'important' | 'news' | 'notifications' | 'other') =>
  h.api.threads(id, { kind: 'category', category }, 50).rows

before(async () => {
  h = await setup()
})
after(() => h.stop())

test('a wrong password is refused with a plain message', async () => {
  await assert.rejects(h.api.addAccount({ ...h.account, password: 'nope' }), /didn’t accept/)
  assert.equal(h.api.accounts().length, 0)
})

test('an account syncs and sorts mail into categories', async () => {
  id = await h.api.addAccount(h.account)
  await until(ready, 'first sync')
  assert.deepEqual(h.api.counts(id), {
    important: 1,
    news: 1,
    notifications: 1,
    other: 1,
    inbox: 4,
    spam: 0,
    unread: {
      needs: 0,
      important: 1,
      news: 1,
      notifications: 1,
      other: 0,
      inbox: 3,
      junk: 0,
      starred: 0,
      snoozed: 0,
    },
  })
  const [first] = rows('important')
  assert.equal(first?.sender, 'Nora Lind')
  assert.equal(first?.snippet, 'Second line is better. Ship it.')
  assert.equal(first?.count, 2)
  assert.equal(first?.unread, true)
  assert.equal(rows('other')[0]?.subject, 'Grüße aus München')
  assert.equal(rows('other')[0]?.attachments, true)
  assert.equal(h.api.accounts()[0]?.unread, 3)
  assert.equal('secret' in h.api.accounts()[0]!, false)
})

test('a thread holds both sides, sent mail included', async () => {
  const thread = await h.api.thread(id, rows('important')[0]!.id)
  assert.deepEqual(
    thread?.messages.map((one) => [one.mine, one.from.name]),
    [
      [true, 'Leni'],
      [false, 'Nora Lind'],
    ],
  )
})

test('reading and starring reach the server', async () => {
  const thread = rows('important')[0]!.id
  h.api.act([thread], 'read')
  h.api.act([thread], 'star')
  assert.equal(rows('important')[0]?.unread, false)
  await until(
    () => h.imap.flags('INBOX').some((f) => f.includes('\\Seen') && f.includes('\\Flagged')),
    'flags on the server',
  )
})

test('archiving moves mail on the server, and undo brings it back', async () => {
  const thread = rows('news')[0]!.id
  const undo = h.api.act([thread], 'archive')
  assert.equal(rows('news').length, 0)
  await until(() => h.imap.count('Archive') === 1 && h.imap.count('INBOX') === 3, 'moved')
  h.api.undo(undo)
  assert.equal(rows('news').length, 1)
  await until(() => h.imap.count('Archive') === 0 && h.imap.count('INBOX') === 4, 'moved back')
})

test('new mail arrives by itself and notifies', async () => {
  await h.imap.deliver({
    from: ['Nora Lind', 'nora@example.com'],
    subject: 'One more thing',
    text: 'Can you call me?',
    at: new Date(),
  })
  await until(() => rows('important').length === 2, 'arrival')
  await until(() => rows('important')[0]?.snippet === 'Can you call me?', 'snippet')
  const note = h.events.find((one) => one.type === 'notify')
  assert.equal(note?.type === 'notify' && note.title, 'Nora Lind')
})

test('search finds words in bodies, senders and accents', () => {
  const find = (query: string) =>
    h.api.threads(id, { kind: 'search', query }, 50).rows.map((row) => row.subject)
  assert.deepEqual(find('cafe'), ['Grüße aus München'])
  assert.deepEqual(find('from:github'), ['[keni-mail] Build passed'])
  assert.deepEqual(find('has:attachment'), ['Grüße aus München'])
  assert.deepEqual(find('" OR *'), [])
  assert.equal(find('nora').length, 2)
})

test('attachments download with their content', async () => {
  const thread = await h.api.thread(id, rows('other')[0]!.id)
  const file = thread!.messages[0]!.attachments[0]!
  assert.equal(file.name, 'plan.txt')
  const path = await h.api.saveAttachment(file.id, h.dir)
  assert.equal(await readFile(path, 'utf8'), 'the plan')
})

test('sending delivers, files a copy in Sent and keeps bcc out of the message', async () => {
  const quote = '<blockquote type="cite">Second line is better.</blockquote>'
  h.api.saveDraft(
    draftFor(id, {
      bcc: [{ name: '', address: 'quiet@example.com' }],
      inReplyTo: '<b@example.com>',
      references: '<a@keni.test> <b@example.com>',
      subject: 'Re: Launch copy',
      quote,
    }),
  )
  h.api.send('d1', Date.now())
  await until(() => h.smtp.received.length === 1, 'delivery')
  const [mail] = h.smtp.received
  assert.deepEqual(mail?.to, ['nora@example.com', 'quiet@example.com'])
  assert.match(mail!.raw, /In-Reply-To: <b@example\.com>/)
  assert.doesNotMatch(mail!.raw, /quiet@example\.com/)
  await until(() => h.imap.count('Sent') === 2, 'copy in Sent')
  assert.equal(h.api.draft('d1'), null)
  await until(
    () => rows('important').find((r) => r.subject.includes('Launch'))?.count === 3,
    'thread',
  )
})

test('unsend stops a message, and a refused one is kept', async () => {
  h.api.saveDraft(draftFor(id, { id: 'd2', subject: 'Later' }))
  h.api.send('d2', Date.now() + 60_000)
  assert.equal(h.api.draft('d2')?.state, 'scheduled')
  assert.equal(h.api.unsend('d2')?.state, 'draft')
  h.smtp.refuse(true)
  h.api.send('d2', Date.now())
  await until(() => h.api.draft('d2')?.state === 'failed', 'failure')
  assert.match(h.api.draft('d2')!.error, /Mailbox is full/)
  h.smtp.refuse(false)
  h.api.deleteDraft('d2')
})

test('snoozed mail leaves the inbox and comes back unread', async () => {
  const thread = rows('notifications')[0]!.id
  h.api.act([thread], 'read')
  h.api.snooze([thread], Date.now() + 700)
  assert.equal(rows('notifications').length, 0)
  assert.equal(h.api.threads(id, { kind: 'snoozed' }, 10).rows.length, 1)
  await until(() => rows('notifications')[0]?.unread, 'wake')
})

test('moving a sender sticks for their next message', async () => {
  h.api.categorize(id, 'hello@weekly.example', 'important')
  assert.equal(rows('news').length, 0)
  await h.imap.deliver({
    from: ['The Weekly', 'hello@weekly.example'],
    subject: 'Issue 42',
    text: 'More links.',
    at: new Date(),
    headers: { 'List-Unsubscribe': '<https://weekly.example/u/1>' },
  })
  await until(() => rows('important').some((row) => row.subject === 'Issue 42'), 'issue 42')
})

test('a sender can have a category of their own', async () => {
  const who = 'nora@example.com'
  const group = () => h.api.accounts()[0]!.groups
  const inside = (own: number) =>
    h.api.threads(id, { kind: 'category', category: `own:${own}` }, 50).rows
  const before = rows('important').map((row) => row.id)
  const own = h.api.addGroup(id, '  Nora  ', [who.toUpperCase()])
  assert.deepEqual(
    group().map((one) => [one.name, one.senders.map((it) => it.address)]),
    [['Nora', [who]]],
  )
  const kept = inside(own).length
  assert.ok(kept > 0)
  assert.ok(inside(own).every((row) => row.address === who))
  assert.equal(h.api.counts(id)[`own:${own}`], kept)

  await h.imap.deliver({
    from: ['Nora Lind', who],
    subject: 'For the new category',
    text: 'Hi',
    at: new Date(),
  })
  await until(() => inside(own).some((row) => row.subject === 'For the new category'), 'sorted')

  h.api.renameGroup(own, 'Friends')
  h.api.renameGroup(own, '   ')
  assert.equal(group()[0]?.name, 'Friends')
  h.api.categorize(id, 'hello@weekly.example', 'own:999')
  assert.ok(rows('important').some((row) => row.subject === 'Issue 42'))

  h.api.removeGroup(own)
  assert.deepEqual(group(), [])
  const after = rows('important').map((row) => row.id)
  assert.ok(before.every((one) => after.includes(one)))
  assert.ok(h.api.addGroup(id, 'Next', []) > own)
  h.api.removeGroup(group()[0]!.id)
})

test('removing an account clears everything it stored', async () => {
  await h.api.removeAccount(id)
  assert.equal(h.api.accounts().length, 0)
  assert.equal(h.api.threads(id, { kind: 'search', query: 'nora' }, 10).total, 0)
})

test('servers without MOVE, UIDPLUS, CONDSTORE or an Archive folder still work', async () => {
  const plain = await setup({ plugins: ['IDLE', 'SPECIAL-USE'], folders: ['Sent', 'Trash'] })
  try {
    const one = await plain.api.addAccount(plain.account)
    await until(() => plain.api.accounts()[0]?.state === 'ready', 'sync')
    const list = () => plain.api.threads(one, { kind: 'role', role: 'inbox' }, 50).rows
    const first = list()[0]!
    plain.api.act([first.id], 'archive')
    await until(() => plain.imap.count('INBOX') === 3, 'moved')
    await until(
      () => plain.api.threads(one, { kind: 'role', role: 'archive' }, 5).rows.length === 1,
      'archive',
    )
    assert.equal(plain.imap.count('Archive'), 1)
    const kept = plain.api.threads(one, { kind: 'role', role: 'archive' }, 5).rows[0]
    assert.equal(kept?.snippet, 'Second line is better. Ship it.')
    plain.api.act([list()[0]!.id], 'trash')
    await until(() => plain.imap.count('Trash') === 1, 'trashed')
  } finally {
    await plain.stop()
  }
})

test('a big mailbox pages back to the start', async () => {
  const many = Array.from({ length: 520 }, (_, n) => ({
    from: ['Nora Lind', `nora${n}@example.com`] as [string, string],
    subject: `Message ${n}`,
    text: `Body ${n}`,
    at: ago(1000 + n),
  }))
  const big = await setup({}, { INBOX: many })
  try {
    const one = await big.api.addAccount(big.account)
    await until(() => big.api.counts(one).inbox === 520, 'backfill', 20_000)
    const page = big.api.threads(one, { kind: 'role', role: 'inbox' }, 600)
    assert.equal(page.rows[0]?.subject, 'Message 0')
    assert.equal(page.rows.at(-1)?.subject, 'Message 519')
    await until(() => !big.api.threads(one, { kind: 'role', role: 'inbox' }, 600).more, 'complete')
  } finally {
    await big.stop()
  }
})

test('closing does not wait for a server that never answers', async () => {
  const silent = createServer(() => {})
  await new Promise<void>((done) => silent.listen(0, '127.0.0.1', done))
  const { port } = silent.address() as AddressInfo
  const server = { host: '127.0.0.1', port, security: 'none' as const }
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-silent-'))
  const store = new Store(join(dir, 'mail.db'))
  store.addAccount({
    email: 'hello@keni.test',
    name: 'Leni',
    provider: 'custom',
    auth: 'password',
    username: 'hello',
    secret: JSON.stringify({ password: 'x' }),
    imap: server,
    smtp: server,
  })
  store.close()
  const met = new Promise((done) => silent.once('connection', done))
  const engine = await createEngine({
    shop: FREE,
    dir,
    encrypt: async (text) => text,
    decrypt: async (text) => text,
    openExternal() {},
    async openPath() {},
    emit() {},
  })
  await met
  const from = performance.now()
  await engine.close()
  assert.ok(performance.now() - from < 1000)
  silent.close()
  await rm(dir, { recursive: true, force: true })
})

test('closing right after mail arrives leaves nothing running', async () => {
  const loose: unknown[] = []
  const catcher = (error: unknown) => loose.push(error)
  process.on('uncaughtException', catcher)
  process.on('unhandledRejection', catcher)
  const brief = await setup()
  try {
    await brief.api.addAccount(brief.account)
    await until(() => brief.api.accounts()[0]?.state === 'ready', 'sync')
    await new Promise((resolve) => setTimeout(resolve, 300))
    await brief.imap.deliver({
      from: ['Nora Lind', 'nora@example.com'],
      subject: 'Just as you leave',
      text: 'Too late?',
      at: new Date(),
    })
    await new Promise((resolve) => setTimeout(resolve, 100))
  } finally {
    await brief.stop()
  }
  await new Promise((resolve) => setTimeout(resolve, 500))
  process.off('uncaughtException', catcher)
  process.off('unhandledRejection', catcher)
  assert.deepEqual(loose, [])
})

test('spam goes to Spam by itself, and what I decide sticks', async () => {
  const one = await setup({}, { INBOX: [], Sent: [] })
  try {
    const account = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready', 'sync')
    const scam = (n: number) => ({
      from: ['PayPal', 'service@paypa1.com'] as [string, string],
      subject: `Your account is limited ${n}`,
      text: 'Your account has been limited. Confirm your identity within 24 hours.',
      html: '<p>Your account has been limited.</p><a href="https://paypa1.com/x">Log in</a>',
      at: new Date(),
    })
    const list = (role: 'inbox' | 'junk') =>
      one.api.threads(account, { kind: 'role', role }, 10).rows
    await one.imap.deliver(scam(1))
    await until(() => list('junk').length === 1, 'moved to Spam')
    await until(() => one.imap.count('Spam') === 1, 'moved on the server')
    assert.equal(list('inbox').length, 0)
    assert.equal(one.api.counts(account).spam, 1)
    assert.ok(!one.events.some((event) => event.type === 'notify'))

    const id = list('junk')[0]!.id
    const undo = one.api.act([id], 'inbox')
    assert.equal(list('inbox')[0]?.verdict, 'ok')
    await one.imap.deliver(scam(2))
    await until(() => list('inbox').length === 2, 'an allowed sender stays')
    one.api.undo(undo)
    assert.equal(list('junk').length, 1)

    one.api.setSettings({ spam: 'warn' })
    await one.imap.deliver({ ...scam(3), from: ['PayPal', 'help@paypa1.com'] })
    await until(() => list('inbox').length === 2, 'warn keeps it in the inbox')
    await until(() => list('inbox')[0]?.verdict === 'spam', 'warned')
    const thread = one.api.thread(account, list('inbox')[0]!.id)
    assert.match(thread?.messages[0]?.why[0] ?? '', /paypa1\.com looks like paypal/)

    one.api.setSettings({ spam: 'move' })
    await one.imap.deliver({
      from: ['Ana', 'ana@example.com'],
      subject: 'Lunch?',
      text: 'Friday at one?',
      at: new Date(),
    })
    await until(() => list('inbox')[0]?.subject === 'Lunch?', 'ordinary mail stays')
    one.api.act([list('inbox')[0]!.id], 'junk')
    await one.imap.deliver({
      from: ['Ana', 'ana@example.com'],
      subject: 'Dinner then?',
      text: 'Or Saturday?',
      at: new Date(),
    })
    await until(() => list('junk').some((row) => row.subject === 'Dinner then?'), 'marked sender')
  } finally {
    await one.stop()
  }
})

test('the first sync knows who I write to before it judges', async () => {
  const at = new Date()
  const one = await setup(
    {},
    {
      INBOX: [
        {
          from: ['Marek Dvorak', 'office_desk77@gmail.com'],
          subject: 'Are you at your desk?',
          text: 'I need gift cards for a client. Please buy five and send me the codes.',
          at,
        },
        { from: ['Marek Dvorak', 'marek@example.com'], subject: 'Tabs', text: 'Two or one?', at },
      ],
      Sent: [
        {
          from: ['Leni', 'leni@keni.test'],
          to: 'marek@example.com',
          subject: 'Hello',
          text: 'Hello Marek',
          at,
        },
      ],
    },
  )
  try {
    const account = await one.api.addAccount(one.account)
    const inbox = () => one.api.threads(account, { kind: 'role', role: 'inbox' }, 10).rows
    const verdict = (subject: string) => inbox().find((row) => row.subject === subject)?.verdict
    await until(() => verdict('Are you at your desk?') === 'danger', 'the fake is flagged')
    assert.equal(verdict('Tabs'), 'ok')
  } finally {
    await one.stop()
  }
})

test('mail that lands while another is moved back is not missed', async () => {
  const one = await setup({}, { INBOX: [boxes.INBOX![0]!], Sent: [] })
  try {
    const account = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready', 'sync')
    const inbox = () => one.api.threads(account, { kind: 'role', role: 'inbox' }, 10).rows
    const undo = one.api.act([inbox()[0]!.id], 'archive')
    await until(() => one.imap.count('Archive') === 1, 'archived')
    one.api.undo(undo)
    await one.imap.deliver({
      from: ['Ana', 'ana@example.com'],
      subject: 'Just now',
      text: 'Did this arrive?',
      at: new Date(),
    })
    await until(() => one.imap.count('INBOX') === 2, 'both on the server')
    await until(() => inbox().length === 2, 'both here')
  } finally {
    await one.stop()
  }
})

test('checks stored by an older version are read again', async () => {
  const one = await setup()
  let engine = one.engine
  try {
    const account = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready', 'sync')
    const inbox = one.api.threads(account, { kind: 'role', role: 'inbox' }, 10).rows
    const row = inbox.find((it) => it.subject === 'Issue 41')!
    const mail = one.api.thread(account, row.id)!.messages[0]!.id
    const real = engine.store.evidence(mail)!.head!
    assert.notEqual(real.dmarc, 'pass')
    for (const [version, dmarc] of [
      [1, 'pass'],
      [4, 'fail'],
    ] as const) {
      engine.store.setHead(mail, { ...real, dmarc })
      engine.store.version(version)
      await engine.close()

      engine = await createEngine({
        shop: FREE,
        dir: one.dir,
        encrypt: async (text) => Buffer.from(text).toString('base64'),
        decrypt: async (text) => Buffer.from(text, 'base64').toString(),
        openExternal: () => {},
        openPath: async () => {},
        emit: () => {},
      })
      const head = () => engine.store.evidence(mail)?.head
      await until(() => head() && head()?.dmarc !== dmarc, 'read again')
      assert.deepEqual(head(), real)
      await until(() => engine.store.version() === 5, 'the last step')
    }
  } finally {
    await engine.close().catch(() => {})
    await Promise.all([one.imap.stop(), one.smtp.stop()])
    await rm(one.dir, { recursive: true, force: true })
  }
})

test('a saved password that can’t be read asks for a new sign-in', async () => {
  const one = await setup()
  let engine = one.engine
  try {
    const account = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready', 'sync')
    await engine.close()
    engine = await createEngine({
      shop: FREE,
      dir: one.dir,
      encrypt: async (text) => Buffer.from(text).toString('base64'),
      decrypt: async () => Promise.reject(new Error('Error while decrypting the ciphertext')),
      openExternal: () => {},
      openPath: async () => {},
      emit: () => {},
    })
    await until(() => engine.api.accounts()[0]?.state === 'auth', 'asks to sign in')
    assert.match(engine.api.accounts()[0]!.error, /sign in again/)
    await engine.api.updatePassword(account, PASS)
    await until(() => engine.api.accounts()[0]?.state === 'ready', 'works again')
  } finally {
    await engine.close().catch(() => {})
    await Promise.all([one.imap.stop(), one.smtp.stop()])
    await rm(one.dir, { recursive: true, force: true })
  }
})

test('logos are looked up once and kept', async () => {
  const asked: string[] = []
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const engine = await createEngine({
    shop: FREE,
    dir,
    encrypt: async (text) => text,
    decrypt: async (text) => text,
    openExternal: () => {},
    openPath: async () => {},
    emit: () => {},
    findLogo: async (site) => {
      asked.push(site)
      if (site === 'offline.example') throw new Error('offline')
      return site === 'shop.example' ? 'data:image/png;base64,AA==' : ''
    },
  })
  try {
    const both = await Promise.all([
      engine.api.logo('shop.example'),
      engine.api.logo('shop.example'),
    ])
    assert.deepEqual(both, ['data:image/png;base64,AA==', 'data:image/png;base64,AA=='])
    assert.equal(await engine.api.logo('none.example'), '')
    assert.equal(await engine.api.logo('none.example'), '')
    assert.equal(await engine.api.logo('offline.example'), '')
    assert.equal(await engine.api.logo('offline.example'), '')
    assert.equal(await engine.api.logo('http://evil.example/x'), '')
    assert.deepEqual(asked, ['shop.example', 'none.example', 'offline.example', 'offline.example'])
    engine.api.setSettings({ logos: false })
    assert.equal(await engine.api.logo('shop.example'), '')
  } finally {
    await engine.close()
    await rm(dir, { recursive: true, force: true })
  }
})

test('quitting doesn’t wait for a lookup that never answers', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-quit-'))
  const stuck = `
    const { EventEmitter } = require('node:events')
    process.parentPort = Object.assign(new EventEmitter(), { postMessage() {} })
    require('node:crypto').pbkdf2('a', 'b', 2 ** 31 - 1, 64, 'sha512', () => {})
    setTimeout(() => process.parentPort.emit('message', { data: { close: true }, ports: [] }), 1000)
  `
  await writeFile(join(dir, 'stuck.cjs'), stuck)
  const entry = fileURLToPath(new URL('../src/engine/index.ts', import.meta.url))
  const engine = spawn(process.execPath, ['-r', join(dir, 'stuck.cjs'), entry], {
    env: { ...process.env, KENI_DATA: dir },
    stdio: 'ignore',
  })
  const gone = new Promise((done) => engine.once('exit', () => done('gone')))
  const late = new Promise((done) => setTimeout(() => done('still there'), 20_000).unref())
  try {
    assert.equal(await Promise.race([gone, late]), 'gone')
    assert.ok(existsSync(join(dir, 'mail.db')))
  } finally {
    engine.kill('SIGKILL')
    await gone
    await rm(dir, { recursive: true, force: true })
  }
})

const ownFolders = (one: Awaited<ReturnType<typeof setup>>, id: number) =>
  one.api
    .accounts()
    .find((account) => account.id === id)
    ?.folders.filter((folder) => !folder.role) ?? []

test('Gmail’s copies of starred and important mail are not shown as folders', async () => {
  const one = await setup({ gmail: true })
  try {
    const id = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready')
    assert.deepEqual(
      ownFolders(one, id).map((folder) => folder.name),
      ['Belege'],
    )
  } finally {
    await one.stop()
  }
})

test('folders are made, filled, renamed and removed on the server, and no mail is lost', async () => {
  const one = await setup({ own: { Travel: [] } })
  try {
    const id = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready')
    const inbox = () => one.api.threads(id, { kind: 'role', role: 'inbox' }, 50).rows
    const inside = (folder: number) => one.api.threads(id, { kind: 'folder', id: folder }, 50).rows
    const total = one.imap.count('INBOX') + one.imap.count('Archive')

    const work = await one.api.addFolder(id, ' Work /  Invoices ', 'green')
    assert.ok(one.imap.has('Work/Invoices'))
    const made = ownFolders(one, id).find((folder) => folder.id === work)
    assert.equal(made?.name, 'Work / Invoices')
    assert.equal(made?.color, 'green')
    await assert.rejects(one.api.addFolder(id, 'travel'), /already/)
    await assert.rejects(one.api.addFolder(id, ' / '), /name/)

    const mail = inbox().find((row) => row.subject === 'Issue 41')
    assert.ok(mail)
    assert.equal(mail.folder, 0)
    const undo = one.api.act([mail.id], `folder:${work}`)
    assert.ok(!inbox().some((row) => row.id === mail.id))
    assert.deepEqual(
      inside(work).map((row) => [row.id, row.folder]),
      [[mail.id, work]],
    )
    assert.equal(one.api.thread(id, mail.id)?.folder, work)
    assert.equal(one.api.counts(id).unread[`f:${id}:Work/Invoices`], 1)
    await until(() => one.imap.count('Work/Invoices') === 1)
    one.api.undo(undo)
    await until(() => one.imap.count('Work/Invoices') === 0)
    assert.ok(inbox().some((row) => row.id === mail.id))

    one.api.act([mail.id], `folder:${work}`)
    await until(() => one.imap.count('Work/Invoices') === 1)
    one.api.setSettings({ boxes: [`f:${id}:Work/Invoices`, 'inbox'] })
    await one.api.changeFolder(work, { name: 'Bills', color: '' })
    assert.ok(one.imap.has('Bills'))
    assert.ok(!one.imap.has('Work/Invoices'))
    assert.deepEqual(one.api.settings().boxes, [`f:${id}:Bills`, 'inbox'])
    const renamed = ownFolders(one, id).find((folder) => folder.id === work)
    assert.deepEqual([renamed?.name, renamed?.color], ['Bills', ''])
    assert.deepEqual(
      inside(work).map((row) => row.id),
      [mail.id],
    )

    await one.api.removeFolder(work)
    assert.ok(!one.imap.has('Bills'))
    assert.deepEqual(one.api.settings().boxes, ['inbox'])
    assert.equal(one.imap.count('INBOX') + one.imap.count('Archive'), total)
    await until(() =>
      one.api
        .threads(id, { kind: 'role', role: 'archive' }, 50)
        .rows.some((row) => row.subject === 'Issue 41'),
    )
    const role = one.api.accounts()[0]?.folders.find((folder) => folder.role === 'inbox')
    await assert.rejects(one.api.removeFolder(role?.id ?? 0), /needs this mailbox/)
  } finally {
    await one.stop()
  }
})

test('archiving inside a folder takes the mail out of it', async () => {
  const one = await setup({ own: { Travel: [] } })
  try {
    const id = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready')
    const travel = ownFolders(one, id)[0]?.id ?? 0
    const [mail] = one.api.threads(id, { kind: 'role', role: 'inbox' }, 50).rows
    assert.ok(mail)
    one.api.act([mail.id], `folder:${travel}`)
    await until(() => one.imap.count('Travel') > 0)
    const before = one.imap.count('Archive')
    assert.ok(one.api.act([mail.id], 'archive').length > 0)
    await until(() => one.imap.count('Travel') === 0 && one.imap.count('Archive') > before)
  } finally {
    await one.stop()
  }
})

test('a folder with folders inside is not deleted, and servers without extras work too', async () => {
  const one = await setup({ plugins: ['IDLE'], own: { Travel: [] } })
  try {
    const id = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready')
    const outer = await one.api.addFolder(id, 'Club')
    const inner = await one.api.addFolder(id, 'Club / Fees')
    await assert.rejects(one.api.removeFolder(outer), /folders inside/)
    const [mail] = one.api.threads(id, { kind: 'role', role: 'inbox' }, 50).rows
    assert.ok(mail)
    one.api.act([mail.id], `folder:${inner}`)
    await until(() => one.imap.count('Club/Fees') > 0)
    await one.api.changeFolder(outer, { name: 'Verein' })
    assert.deepEqual(
      ownFolders(one, id).map((folder) => folder.name),
      ['Travel', 'Verein', 'Verein / Fees'],
    )
    await until(() => one.api.threads(id, { kind: 'folder', id: inner }, 5).rows.length === 1)
    await one.api.removeFolder(inner)
    await one.api.removeFolder(outer)
    assert.deepEqual(
      ownFolders(one, id).map((folder) => folder.name),
      ['Travel'],
    )
  } finally {
    await one.stop()
  }
})

test('mail can be sorted, and all accounts can be seen at once', async () => {
  const one = await setup()
  const out = await startSmtp('two@keni.test', PASS)
  const second = await startImap('two@keni.test', PASS, {
    INBOX: [
      {
        from: ['Aaron Ax', 'aaron@example.com'],
        subject: 'Zebra',
        text: 'From the other account',
        at: ago(5),
        flags: ['\\Flagged'],
      },
    ],
    Sent: [],
  })
  try {
    const id = await one.api.addAccount(one.account)
    const other = await one.api.addAccount({
      ...one.account,
      email: 'two@keni.test',
      username: 'two@keni.test',
      imap: { ...one.account.imap, port: second.port },
      smtp: { ...one.account.smtp, port: out.port },
    })
    await until(() => one.api.accounts().every((it) => it.state === 'ready'))
    const inbox = { kind: 'role', role: 'inbox' } as const
    const all = (sort?: Sort) => one.api.threads(0, inbox, 50, sort).rows
    assert.equal(all().length, one.api.threads(id, inbox, 50).rows.length + 1)
    assert.deepEqual(new Set(all().map((row) => row.accountId)), new Set([id, other]))
    const dates = all().map((row) => row.date)
    assert.deepEqual(
      dates,
      [...dates].sort((a, b) => b - a),
    )
    assert.deepEqual(
      all('oldest').map((row) => row.id),
      all()
        .map((row) => row.id)
        .toReversed(),
    )
    const names = all('sender').map((row) => row.sender)
    assert.equal(names[0], 'Aaron Ax')
    assert.deepEqual(
      names,
      [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })),
    )
    assert.equal(all('subject').at(-1)?.subject, 'Zebra')
    assert.equal(all('starred')[0]?.subject, 'Zebra')
    const unread = all('unread').map((row) => row.unread)
    assert.deepEqual(
      unread,
      [...unread].sort((a, b) => +b - +a),
    )
    assert.equal(all('files')[0]?.attachments, true)
    const zebra = all('starred')[0]!
    assert.equal(one.api.thread(0, zebra.id)?.accountId, other)
    const both = [one.api.counts(id), one.api.counts(other), one.api.counts(0)] as const
    assert.equal(both[2].unread['inbox'], both[0].unread['inbox']! + both[1].unread['inbox']!)
    assert.equal(both[2].unread['starred'], both[0].unread['starred']! + 1)
    one.api.act([zebra.id, all().find((row) => row.accountId === id)!.id], 'archive')
    await until(() => second.count('INBOX') === 0)
    assert.ok(!all().some((row) => row.id === zebra.id))
    assert.equal(one.api.threads(0, { kind: 'search', query: 'zebra' }, 5).rows.length, 1)
  } finally {
    await one.stop()
    await second.stop()
    await out.stop()
  }
})

test('newsletters are listed and can be left', async () => {
  const asked: string[] = []
  const letter = (
    name: string,
    address: string,
    headers: Record<string, string>,
    minutes = 60,
  ) => ({
    from: [name, address] as [string, string],
    subject: 'Issue 1',
    text: 'Hello.',
    at: ago(minutes),
    headers,
  })
  const one = await setup(
    {},
    {
      INBOX: [
        letter('One Click', 'hi@one.example', {
          'List-Unsubscribe': '<mailto:out@one.example>, <https://one.example/u>',
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        }),
        letter(
          'One Click',
          'hi@one.example',
          { 'List-Unsubscribe': '<https://one.example/old>' },
          900,
        ),
        letter('By Mail', 'hi@mail.example', {
          'List-Unsubscribe': '<mailto:out@mail.example?subject=stop%20please>',
        }),
        letter('By Page', 'hi@page.example', { 'List-Unsubscribe': '<https://page.example/u>' }),
        letter('Broken', 'hi@broken.example', {
          'List-Unsubscribe': '<https://broken.example/u>',
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        }),
        letter('GitHub', 'notifications@github.com', {
          'List-Unsubscribe': '<https://github.com/u>',
        }),
        letter('Ana', 'ana@example.com', {}),
      ],
      Sent: [],
    },
    {
      leave: async (link) => {
        asked.push(link)
        return !link.includes('broken')
      },
    },
  )
  try {
    const me = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready', 'sync')
    const list = () => one.api.subscriptions(me)
    assert.deepEqual(
      list()
        .map((it) => [it.address, it.total, it.left])
        .toSorted(),
      [
        ['hi@broken.example', 1, 0],
        ['hi@mail.example', 1, 0],
        ['hi@one.example', 2, 0],
        ['hi@page.example', 1, 0],
      ],
    )
    const left = (address: string) => list().find((it) => it.address === address)!.left > 0

    assert.deepEqual(await one.api.leaveList(me, 'hi@one.example'), { how: 'done', url: '' })
    assert.deepEqual(asked, ['https://one.example/u'])
    assert.equal(one.smtp.received.length, 0)
    assert.equal(left('hi@one.example'), true)

    assert.deepEqual(await one.api.leaveList(me, 'hi@mail.example'), { how: 'mail', url: '' })
    assert.deepEqual(one.smtp.received[0]?.to, ['out@mail.example'])
    assert.match(one.smtp.received[0]?.raw ?? '', /^Subject: stop please\r?$/m)
    assert.equal(left('hi@mail.example'), true)

    for (const site of ['page', 'broken'])
      assert.deepEqual(await one.api.leaveList(me, `hi@${site}.example`), {
        how: 'page',
        url: `https://${site}.example/u`,
      })
    assert.equal(left('hi@page.example'), false)
    one.api.markLeft(me, 'hi@page.example')
    assert.equal(left('hi@page.example'), true)
    await assert.rejects(one.api.leaveList(me, 'ana@example.com'), /way to unsubscribe/)
    assert.equal(asked.length, 2)
  } finally {
    await one.stop()
  }
})

const issue = (name: string, minutes: number, link = name, click = true) => ({
  from: [name, `${name}@lists.example`] as [string, string],
  subject: link,
  text: 'Latest issue',
  at: ago(minutes),
  headers: {
    'List-Unsubscribe': `<https://lists.example/${link}>`,
    ...(click ? { 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {}),
  },
})

test('bulk unsubscribe uses only selected list messages, once per sender and account', async () => {
  const calls: string[] = []
  const one = await setup(
    {},
    {
      INBOX: [
        issue('daily', 1, 'unselected'),
        issue('Daily', 2, 'selected'),
        issue('daily', 3, 'older'),
        { ...issue('weekly', 4), id: '<weekly@lists.example>' },
        { ...issue('monthly', 5), parents: ['<weekly@lists.example>'] },
        { ...issue('friend', 6), headers: {} },
        {
          ...issue('notice', 7),
          headers: { ...issue('notice', 7).headers, 'Auto-Submitted': 'auto-generated' },
        },
        { ...issue('invalid', 8), headers: { 'List-Unsubscribe': '<mailto:bad>' } },
        issue('past', 9),
      ],
      Spam: [issue('junk', 1)],
      Sent: [issue('sent', 1)],
    },
    {
      leave: async (link) => {
        calls.push(link)
        return true
      },
    },
  )
  const email = 'second@keni.test'
  const second = await startImap(email, PASS, { INBOX: [issue('daily', 10, 'second')] })
  const smtp = await startSmtp(email, PASS)
  try {
    const { api, account } = one
    const me = await api.addAccount(account)
    const other = await api.addAccount({
      ...account,
      email,
      username: email,
      imap: { ...account.imap, port: second.port },
      smtp: { ...account.smtp, port: smtp.port },
    })
    await until(() => api.accounts().every((it) => it.state === 'ready'))
    const rows = api.threads(0, { kind: 'role', role: 'inbox' }, 30).rows
    assert.ok(rows.some((row) => row.count === 2))
    const ids = rows.filter((row) => row.subject !== 'unselected').map((row) => row.id)
    for (const role of ['junk', 'sent'] as const) {
      ids.push(...api.threads(me, { kind: 'role', role }, 10).rows.map((row) => row.id))
    }
    await api.leaveList(me, 'PAST@lists.example')
    api.markLeft(me, 'monthly@lists.example')
    const lists = api.listsToLeave(ids)
    assert.deepEqual(
      lists.map((it) => [it.accountId, it.address]),
      [
        [me, 'daily@lists.example'],
        [me, 'weekly@lists.example'],
        [other, 'daily@lists.example'],
      ],
    )
    const batch = api.leaveLists(lists)
    assert.deepEqual(api.listsToLeave(ids), [])
    await assert.rejects(api.leaveList(other, 'DAILY@lists.example'), /Already/)
    assert.equal((await api.leaveLists(lists)).skipped, 3)
    assert.deepEqual(await batch, { sent: 3, skipped: 0, manual: [], failed: [] })
    assert.deepEqual(api.listsToLeave(ids), [])
    assert.equal((await api.leaveLists(lists)).skipped, 3)
    assert.deepEqual(
      calls.map((link) => new URL(link).pathname),
      ['/past', '/selected', '/weekly', '/second'],
    )
  } finally {
    await one.stop()
    await second.stop()
    await smtp.stop()
  }
})

test('bulk unsubscribe keeps web-only lists manual and retries only failed requests', async () => {
  const calls: string[] = []
  const one = await setup(
    {},
    {
      INBOX: [
        issue('broken', 1),
        issue('web', 2, 'page', false),
        { ...issue('mail', 3), headers: { 'List-Unsubscribe': '<mailto:stop@lists.example>' } },
        issue('single', 4),
      ],
    },
    {
      leave: async (link) => {
        calls.push(link)
        return calls.length > 1
      },
    },
  )
  try {
    const { api } = one
    const me = await api.addAccount(one.account)
    await until(() => api.accounts()[0]?.state === 'ready')
    const ids = api.threads(me, { kind: 'role', role: 'inbox' }, 20).rows.map((row) => row.id)
    const lists = api.listsToLeave(ids)
    assert.equal(lists.length, 4)
    api.markLeft(me, 'single@lists.example')
    const result = await api.leaveLists(lists)
    assert.deepEqual(result, { sent: 1, skipped: 1, manual: [lists[1]], failed: [lists[0]] })
    assert.deepEqual(api.listsToLeave(ids), lists.slice(0, 2))
    assert.equal((await api.leaveLists(result.failed)).sent, 1)
    assert.deepEqual(api.listsToLeave(ids), [lists[1]])
    assert.deepEqual(calls, Array(2).fill('https://lists.example/broken'))
    assert.equal(one.smtp.received.length, 1)
  } finally {
    await one.stop()
  }
})

test('mail that is already here is sorted by the new rules once', async () => {
  const one = await setup(
    {},
    {
      INBOX: [
        {
          from: ['Shop', 'hello@shop.example'],
          subject: 'Your order #12 has shipped',
          text: 'It is on its way.',
          at: ago(30),
          headers: { 'List-Unsubscribe': '<https://shop.example/u>' },
        },
      ],
      Sent: [],
    },
  )
  try {
    const me = await one.api.addAccount(one.account)
    await until(() => one.api.accounts()[0]?.state === 'ready', 'sync')
    const at = () => one.api.threads(me, { kind: 'role', role: 'inbox' }, 5).rows[0]?.category
    assert.equal(at(), 'notifications')
    one.api.categorize(me, 'hello@shop.example', 'other')
    assert.ok(one.engine.store.resort(0, 100) > 0)
    assert.equal(at(), 'other', 'a place chosen by hand stays')
    one.api.categorize(me, 'hello@shop.example', null)
    assert.equal(at(), 'notifications')
  } finally {
    await one.stop()
  }
})
