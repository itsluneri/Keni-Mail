import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { decodeWords, readMime } from '../src/engine/mime.ts'
import { readStructure } from '../src/engine/parse.ts'
import { FREE } from '../src/shared/shop.ts'
import { blankDraft, replyDraft } from '../src/shared/draft.ts'
import type { EngineEvent } from '../src/shared/types.ts'
import { KEY, startCloudflare } from './cloudflare.ts'
import { startImap, startSmtp } from './servers.ts'

const BOX = 'support@shop.example'
const DOMAIN = 'shop.example'
const NAME = 'keni-mail-boxes'

async function until(check: () => unknown, label: string, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  assert.fail(`Timed out: ${label}`)
}

let last = 0
const write = (subject: string, more = '', body = `About ${subject}.`) =>
  [
    'Authentication-Results: mx.cloudflare.net; spf=pass; dkim=pass header.d=example.com; dmarc=pass',
    'From: "Lind, Nora" <nora@example.com>',
    `To: ${BOX}`,
    `Subject: ${subject}`,
    `Message-ID: <m${++last}@example.com>`,
    `Date: ${new Date(Date.now() - 60_000 + last * 1000).toUTCString()}`,
    ...(more ? [more] : []),
    ...(/^content-type/im.test(more) ? [] : ['Content-Type: text/plain; charset=utf-8']),
    '',
    body,
  ].join('\r\n')

async function start(options: Parameters<typeof startCloudflare>[0] = {}) {
  const cloud = await startCloudflare(options)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const open = (at = dir) =>
    createEngine({
      shop: FREE,
      dir: at,
      encrypt: async (text) => Buffer.from(text).toString('base64'),
      decrypt: async (text) => Buffer.from(text, 'base64').toString(),
      openExternal: () => {},
      openPath: async () => {},
      emit: (event) => events.push(event),
      cloudflare: { base: cloud.base, pause: 40, names: `${cloud.base}/names`, gap: 1 },
    })
  let engine = await open()
  const api = () => engine.api
  const box = () =>
    api()
      .accounts()
      .find((one) => one.email === BOX)!
  const list = (role: 'inbox' | 'sent' | 'trash' | 'archive' = 'inbox') =>
    api().threads(box().id, { kind: 'role', role }, 50).rows
  return {
    cloud,
    dir,
    events,
    api,
    box,
    list,
    rows: () => cloud.state.bases[0]!.db.prepare('SELECT * FROM mail ORDER BY came').all(),
    mails: () => cloud.state.spaces[0]!.all,
    /** Looks for new mail now and not in half a minute. */
    look: () => api().reconnect(box().id),
    async make() {
      await api().cloudflareKey(DOMAIN, KEY)
      const made = await api().makeMailbox(BOX)
      await until(() => box().state === 'ready', 'ready')
      return made
    },
    async reopen() {
      await engine.close()
      engine = await open()
    },
    async stop() {
      await engine.close()
      await cloud.stop()
      await rm(dir, { recursive: true, force: true })
    },
  }
}

test('an address gets its own mailbox, and mail comes in and goes out', async () => {
  const one = await start()
  try {
    await assert.rejects(one.api().makeMailbox(BOX), /Connect Cloudflare/)
    assert.deepEqual(await one.make(), { state: 'ready', note: '' })
    assert.deepEqual(
      one.cloud.state.rules.map((rule) => rule.actions),
      [[{ type: 'worker', value: [NAME] }]],
    )
    await assert.rejects(one.api().makeMailbox(BOX), /have this address already/)

    const file = Buffer.from('Ünï cödé file').toString('base64')
    const mixed = [
      '--b1',
      'Content-Type: multipart/alternative; boundary=b2',
      '',
      '--b2',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Gr=C3=BC=C3=9Fe aus dem Laden',
      '--b2',
      'Content-Type: text/html; charset=utf-8',
      '',
      '<p>Hello <b>there</b></p>',
      '--b2--',
      '--b1',
      `Content-Type: text/plain; name="notes.txt"`,
      'Content-Disposition: attachment; filename="notes.txt"',
      'Content-Transfer-Encoding: base64',
      '',
      file,
      '--b1--',
    ].join('\r\n')
    await one.cloud.arrive(
      BOX,
      write('=?utf-8?Q?Gr=C3=BC=C3=9Fe?=', 'Content-Type: multipart/mixed; boundary="b1"', mixed),
    )
    one.look()
    await until(() => one.list().length === 1, 'mail is in')
    const [thread] = one.list()
    const open = await one.api().thread(one.box().id, thread!.id)
    const [mail] = open!.messages
    assert.equal(mail!.subject, 'Grüße')
    assert.equal(mail!.from.name, 'Lind, Nora')
    assert.match(mail!.html, /<b>there<\/b>/)
    assert.equal(mail!.attachments[0]!.name, 'notes.txt')
    const shown = await one.api().preview(mail!.attachments[0]!.id)
    assert.equal(shown.text, 'Ünï cödé file')
    assert.ok(one.events.some((event) => event.type === 'notify' && event.title === 'Lind, Nora'))

    // An answer goes out through Cloudflare and is kept there too.
    const draft = replyDraft(one.box(), open!, mail!, false, { html: '', left: [], date: '' })
    one.api().saveDraft({ ...draft, html: '<p>Thanks!</p>' })
    one.api().send(draft.id, Date.now())
    await until(() => one.cloud.state.sent.length === 1, 'sent')
    assert.equal(one.cloud.state.sent[0]!.from, BOX)
    await until(() => one.rows().length === 2, 'kept')
    assert.equal(one.rows()[1]!['folder'], 'sent')
    await until(async () => {
      const now = await one.api().thread(one.box().id, thread!.id)
      return now!.messages.length === 2
    }, 'the answer is in the same conversation')
  } finally {
    await one.stop()
  }
})

test('what one does with a mail is done at Cloudflare, also from another computer', async () => {
  const one = await start()
  try {
    await one.make()
    for (const subject of ['First', 'Second', 'Third']) await one.cloud.arrive(BOX, write(subject))
    one.look()
    await until(() => one.list().length === 3, 'three mails')
    const ids = one.list().map((it) => it.id)
    one.api().act([ids[0]!], 'read')
    one.api().act([ids[1]!], 'trash')
    await until(() => one.rows().some((row) => row['folder'] === 'trash'), 'moved there')
    await until(() => one.rows().some((row) => row['seen'] === 1), 'read there')

    // Somebody else reads the rest and archives one.
    one.cloud.state.bases[0]!.db.exec(
      `UPDATE mail SET seen = 1, folder = 'archive', rev = (SELECT MAX(rev) + 1 FROM mail)
       WHERE folder = 'inbox' AND seen = 0`,
    )
    one.look()
    await until(() => one.list('archive').length === 1, 'archived here')
    assert.equal(one.list().length, 1)

    await one.api().empty(one.box().id, 'trash')
    await until(() => one.mails().size === 2, 'the mail itself is gone too')
    await until(() => one.rows().filter((row) => row['folder'] === 'gone').length === 1, 'marked')

    // Taking it out of the app leaves it there, and it can come back.
    await one.api().removeAccount(one.box().id)
    assert.equal(one.mails().size, 2)
    await one.make()
    await until(() => one.list().length === 1 && one.list('archive').length === 1, 'all back')
    assert.equal(one.cloud.state.rules.length, 1)
    assert.equal(one.cloud.state.spaces.length, 1)
    assert.ok(!one.events.some((event) => event.type === 'notify' && event.title === 'Third'))
  } finally {
    await one.stop()
  }
})

test('mail that can’t be read yet comes a moment later, and nothing is skipped', async () => {
  const one = await start()
  try {
    await one.make()
    one.cloud.state.slow = true
    await one.cloud.arrive(BOX, write('Slow'))
    one.look()
    await new Promise((done) => setTimeout(done, 300))
    assert.equal(one.list().length, 0)
    one.cloud.state.slow = false
    await one.cloud.arrive(BOX, write('Quick'))
    await one.reopen()
    await until(() => one.list().length === 2, 'both')
    // More of them than fit into one question, and all of them changed at once.
    const { db } = one.cloud.state.bases[0]!
    const add = db.prepare(
      'INSERT INTO mail (id, box, came, size, folder, rev) VALUES (?, ?, 1, 1, ?, 99)',
    )
    for (let at = 0; at < 1200; at++) add.run(`old-${at}`, BOX, 'gone')
    await one.cloud.arrive(BOX, write('After that'))
    one.look()
    await until(() => one.list().length === 3, 'the one behind them')
  } finally {
    await one.stop()
  }
})

test('deleting a mailbox takes everything with it, and only its own', async () => {
  const one = await start()
  try {
    await one.make()
    const other = 'hello@shop.example'
    await one.api().makeMailbox(other)
    for (let at = 0; at < 100; at++) await one.cloud.arrive(BOX, write(`Mail ${at}`))
    await one.cloud.arrive(other, write('Stays'))
    await one.api().dropMailbox(one.box().id)
    assert.equal(one.box(), undefined)
    assert.equal(one.mails().size, 1)
    assert.deepEqual(
      one.rows().map((row) => row['box']),
      [other],
    )
    assert.equal(await one.cloud.arrive(BOX, write('Bounces')), false)
    assert.equal(one.cloud.state.rules.length, 1)
  } finally {
    await one.stop()
  }
})

test('a key that may not do it is asked for, and foreign things stay', async () => {
  const one = await start({ may: false })
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    one.cloud.state.deny = '/d1/'
    const no = await one.api().makeMailbox(BOX)
    assert.equal(no.state, 'key')
    assert.match(no.note, /D1: Edit/)
    assert.equal(one.api().accounts().length, 0)
    one.cloud.state.deny = ''

    one.cloud.state.programs.set(NAME, { text: 'mine', bindings: [] })
    await assert.rejects(one.api().makeMailbox(BOX), /isn’t from Keni Mail/)
    assert.equal(one.cloud.state.programs.get(NAME)!.text, 'mine')
    one.cloud.state.programs.clear()

    one.cloud.state.rules.push({
      id: 'r-other',
      enabled: true,
      matchers: [{ type: 'literal', field: 'to', value: BOX }],
      actions: [{ type: 'forward', value: ['somebody@example.com'] }],
    })
    await assert.rejects(one.api().makeMailbox(BOX), /goes to somebody@example.com/)
    one.cloud.state.rules = []

    // Getting mail works without the paid plan, and it says what doesn’t.
    const made = await one.api().makeMailbox(BOX)
    assert.equal(made.state, 'ready')
    assert.match(made.note, /can’t send from it yet/)
    await until(() => one.box().state === 'ready', 'ready')
    one.cloud.state.deny = '/d1/'
    one.look()
    await until(() => one.box().state === 'auth', 'asks for a key')
    one.cloud.state.deny = ''
    await one.api().updatePassword(one.box().id, KEY)
    await until(() => one.box().state === 'ready', 'works again')
  } finally {
    await one.stop()
  }
})

test('an address that went to another account moves into its own mailbox', async () => {
  const one = await start()
  const me = 'leni@keni.test'
  const imap = await startImap(me, 'test-password', { INBOX: [], Sent: [] })
  const smtp = await startSmtp(me, 'test-password')
  try {
    const id = await one.api().addAccount({
      email: me,
      name: 'Leni',
      provider: 'custom',
      username: me,
      password: 'test-password',
      imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
      smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
    })
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.api().makeAddress({ address: BOX, accountId: id, send: true })
    one.cloud.confirm()
    const gmail = () =>
      one
        .api()
        .accounts()
        .find((it) => it.id === id)!
    await until(() => gmail().aliases.length === 1, 'goes to the account')
    assert.equal(await one.cloud.arrive(BOX, write('Before')), false)

    await one.make()
    assert.equal(gmail().aliases.length, 0)
    assert.equal(one.box().name, 'Leni')
    assert.equal(one.cloud.state.rules.length, 1)
    await one.cloud.arrive(BOX, write('After'))
    one.look()
    await until(() => one.list().length === 1, 'comes into the mailbox')
    await assert.rejects(
      one.api().makeAddress({ address: 'new@shop.example', accountId: one.box().id, send: false }),
      /only holds its own mail/,
    )
    const draft = blankDraft(one.box(), {
      to: [{ name: '', address: 'nora@example.com' }],
      subject: 'Hi',
      html: '<p>Hi</p>',
    })
    one.api().saveDraft(draft)
    one.api().send(draft.id, Date.now())
    await until(() => one.cloud.state.sent.some((it) => it.from === BOX), 'sent from it')
  } finally {
    await one.stop()
    await Promise.all([imap.stop(), smtp.stop()])
  }
})

test('mail of every kind is read', async () => {
  const read = (text: string) =>
    readMime(Buffer.from(text.replaceAll('\n', '\r\n'), 'latin1'), 1, 1)
  assert.equal(decodeWords('=?utf-8?B?R3LDvA==?= =?utf-8?B?w59l?='), 'Grüße')
  assert.equal(decodeWords('=?utf-8?B?R3LD?=\t=?utf-8?B?vMOfZQ==?='), 'Grüße')
  assert.equal(decodeWords('=?iso-8859-1?Q?caf=E9_au_lait?= today'), 'café au lait today')

  const cut = read(`Content-Type: multipart/mixed; boundary="x y"

not a part
--x y
Content-Disposition: attachment; filename*0*=utf-8''%C3%9Cber; filename*1=" alles.pdf"
Content-Type: application/pdf

PDF
--x y not the end
--x y
Content-Type: message/rfc822

Subject: inside
Content-Type: multipart/mixed; boundary=z

--z

hi
--z--`)
  const { files } = readStructure(cut.message.bodyStructure)
  assert.deepEqual(
    files.map((one) => [one.part, one.name]),
    [
      ['1', 'Über alles.pdf'],
      ['2', 'message.eml'],
    ],
  )
  assert.equal(cut.part('1')!.toString(), 'PDF\r\n--x y not the end')

  // Only the server that took it in may say who it is from.
  const forged = read(`Authentication-Results: mx.cloudflare.net; dmarc=fail
Authentication-Results: mx.cloudflare.net; dmarc=pass
Received-SPF: pass
X-Spam-Status: No
From: a@b.test

hi`)
  const head = forged.message.headers!.toString()
  assert.match(head, /dmarc=fail/)
  assert.doesNotMatch(head, /pass|spam/i)

  // Nothing in here may take long or fall over.
  const deep = `${Array.from({ length: 300 }, (_, at) => `Content-Type: multipart/mixed; boundary=b${at}\n\n--b${at}\n`).join('')}hi`
  const many = `Content-Type: multipart/mixed; boundary=b\n\n${'--b\n\nx\n'.repeat(50_000)}`
  const began = Date.now()
  for (const text of [
    '',
    '\n',
    'x',
    deep,
    many,
    'Content-Type: multipart/mixed; boundary=""\n\n--',
  ])
    assert.ok(read(text).message.bodyStructure)
  assert.ok(Date.now() - began < 2000)
})
