import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { imapClient } from '../src/engine/account.ts'
import { Store } from '../src/engine/db.ts'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import { smtpTransport } from '../src/engine/send.ts'
import { gateIn, judge, linksOf, readHead, tokensOf, verified } from '../src/engine/spam.ts'
import { decodeText, htmlToText, preview } from '../src/engine/text.ts'
import { endOf, honest, opens, runs } from '../src/shared/files.ts'
import { contactIn, forwardNote, replyNote } from '../src/shared/notes.ts'
import { isNearby } from '../src/shared/private.ts'
import { splitQuote } from '../src/shared/quote.ts'
import type { EngineEvent, Message } from '../src/shared/types.ts'
import { startImap, startSmtp, type Boxes } from './servers.ts'

const ME = 'leni@keni.test'
const PASS = 'test-password'

async function until(check: () => unknown, what: string, wait = 8000) {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > wait) assert.fail(`Timed out: ${what}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

async function setup(boxes: Boxes = { INBOX: [], Sent: [] }) {
  const imap = await startImap(ME, PASS, boxes)
  const smtp = await startSmtp(ME, PASS)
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
    findLogo: async () => '',
  })
  const add = (email = ME) =>
    engine.api.addAccount({
      email,
      name: 'Leni',
      provider: 'custom',
      username: ME,
      password: PASS,
      imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
      smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
    })
  const ready = () => until(() => engine.api.accounts()[0]?.state === 'ready', 'sync')
  const stop = async () => {
    await engine.close()
    await Promise.all([imap.stop(), smtp.stop()])
    await rm(dir, { recursive: true, force: true })
  }
  return { imap, dir, events, opened, engine, api: engine.api, add, ready, stop }
}

const mail = (patch: Partial<Message>): Message => ({
  id: 1,
  left: 0,
  messageId: '',
  references: '',
  subject: 'Hello',
  from: { name: 'Ana', address: 'ana@shop.example' },
  to: [{ name: '', address: ME }],
  cc: [],
  replyTo: [],
  date: 0,
  mine: false,
  known: false,
  unread: false,
  starred: false,
  loaded: true,
  html: '',
  text: '',
  snippet: '',
  attachments: [],
  unsubscribe: '',
  images: false,
  draft: false,
  logo: '',
  verdict: 'ok',
  why: [],
  sensitive: '',
  ...patch,
})

test('no text makes the parsers crawl', () => {
  const size = 1_000_000
  const fill = (piece: string, head = '', tail = '') =>
    head + piece.repeat(Math.ceil(size / piece.length)) + tail
  const nasty = {
    lines: fill('\n', 'a', 'b'),
    spaces: fill(' ', 'a', 'b'),
    tabs: fill('\t', '-- ', 'x'),
    wrote: fill(' ', 'On a day somebody wrote:', 'x'),
    dashes: fill('-'),
    less: fill('<'),
    comment: fill('<!--'),
    head: fill('<head '),
    style: fill('<style '),
    title: fill('<title>'),
    br: fill('<br '),
    li: fill('<li '),
    link: fill('<a href=http://a.example>'),
    quoted: fill('<a "'),
    linkOpen: fill('" "<a ', '<a '),
    entity: fill('&a'),
    letters: fill('a'),
    dots: fill('a.'),
    at: fill('a@'),
    urls: fill('http://'),
    brackets: fill('[cid'),
    braces: fill('{:'),
  }
  const jobs: Record<string, (text: string) => unknown> = {
    splitQuote,
    htmlToText,
    linksOf,
    preview: (text) => [preview('', text), preview(text, '')],
    quotedPrintable: (text) => decodeText(Buffer.from(text), 'quoted-printable', 'utf-8'),
    contact: (text) => [contactIn(mail({ text })), contactIn(mail({ html: text }))],
    notes: (text) => [replyNote(mail({ text })), forwardNote(mail({ text }))],
    tokens: (text) => tokensOf({ from: 'a@b.example', name: '', subject: '', text, html: text }),
    results: (text) => readHead({ 'authentication-results': text }, 'b.example'),
  }
  const slow: string[] = []
  for (const [job, run] of Object.entries(jobs))
    for (const [kind, text] of Object.entries(nasty)) {
      const start = process.cpuUsage()
      run(text)
      const took = process.cpuUsage(start).user / 1000
      if (took > 700) slow.push(`${job}/${kind} ${Math.round(took)}ms`)
    }
  assert.deepEqual(slow, [])
})

test('text still comes out right', () => {
  assert.equal(
    htmlToText('<head><title>x</title></head><p>One<br/>two</p><!-- no --><style>p{}</style>three'),
    'One\ntwo\nthree',
  )
  assert.equal(htmlToText('<html><head><meta charset=utf-8><body>Hi'), 'Hi')
  assert.equal(splitQuote('Yes.\n\nOn Mon, Ana <a@b.example> wrote:\n> No?').visible.trim(), 'Yes.')
  assert.deepEqual(
    linksOf('<a title="a > b" href="https://evil.example/x">bank.example</a>')[0]?.host,
    'evil.example',
  )
})

test('file names can’t pretend', () => {
  assert.equal(honest('photo\u202egnp.terminal'), 'photognp.terminal')
  assert.equal(endOf('invoice.pdf          .exe . '), 'exe')
  assert.ok(honest(`${'a'.repeat(3000)}.exe`).endsWith('.exe'))
  for (const name of ['a.terminal', 'a.command', 'a.webloc', 'a.exe ', 'a.EXE.', 'a.sh', 'a.url'])
    assert.ok(runs(name) && !opens(name), name)
  for (const name of ['a.pdf', 'Bild.JPG', 'plan.txt', 'b.docx']) assert.ok(opens(name), name)
  for (const name of ['a.html', 'a.svg', 'a', 'a.docm', 'a.unknown']) assert.ok(!opens(name), name)
})

test('sender checks can’t be forged', () => {
  const lines = (...all: string[]) => ({ 'authentication-results': all.join('\n') })
  const paypal = 'service@paypal.com'
  const pass = 'evil.example; dmarc=pass header.from=paypal.com; dkim=pass header.d=paypal.com'
  assert.equal(verified(readHead(lines(pass), null), paypal), false)
  assert.equal(verified(readHead(lines(pass), 'host.example'), paypal), false)
  assert.equal(verified(readHead(lines(pass), 'evil.example'), paypal), true)
  const tricky =
    'mx.host.example; spf=pass (domain of "a); dmarc=pass ("@evil.example) smtp.mailfrom="a; dmarc=pass "@evil.example; dmarc=fail header.from=paypal.com'
  assert.equal(readHead(lines(tricky), 'host.example').dmarc, 'fail')
  assert.equal(
    readHead(lines('host.example; dmarc=pass; dmarc=fail'), 'host.example').dmarc,
    'fail',
  )
  const outlook = 'spf=pass (sender IP is 1.2.3.4) smtp.mailfrom=a.example; dmarc=pass action=none'
  assert.equal(readHead(lines(outlook, pass), '').dmarc, 'pass')
  assert.equal(readHead(lines(pass, outlook), '').dmarc, '')
  assert.equal(gateIn(lines('mx.google.com; spf=pass')), 'google.com')
  assert.equal(gateIn({}), null)
})

test('a program is never fine, even in an answer', () => {
  const it = {
    me: ME,
    myName: 'Leni',
    from: { name: 'Bob', address: 'bob@work.example' },
    replyTo: [],
    subject: 'Re: plan',
    text: 'see file',
    html: '',
    head: null,
    known: false,
    answersMe: true,
    received: 0,
    trust: 0,
    twin: '',
    learned: null,
  }
  assert.equal(judge({ ...it, files: [{ name: 'plan.exe' }] }).verdict, 'danger')
  assert.equal(judge({ ...it, files: [{ name: 'plan.pdf' }] }).verdict, 'ok')
})

test('replies that go somewhere else say so', () => {
  const note = replyNote(mail({ replyTo: [{ name: 'Ana', address: 'ana@other.example' }] }))
  assert.match(note?.text ?? '', /ana@other\.example, not to ana@shop\.example/)
  assert.equal(replyNote(mail({ replyTo: [{ name: '', address: 'x@mail.shop.example' }] })), null)
})

test('addresses on this computer or network are off limits', () => {
  for (const host of [
    'localhost',
    '127.0.0.1',
    '192.168.1.1',
    '10.0.0.8',
    '[::1]',
    'nas.local',
    'router',
  ])
    assert.ok(isNearby(host), host)
  for (const host of ['cdn.shop.example', '8.8.8.8']) assert.ok(!isNearby(host), host)
})

test('mail in my name from someone else is not mine', async () => {
  const one = await setup()
  try {
    const account = await one.add()
    await one.ready()
    await one.imap.deliver({
      from: ['Leni', ME],
      to: `${ME}, accounting@evil.example`,
      subject: 'Invoice',
      text: 'Please pay.',
      at: new Date(),
      headers: { 'Authentication-Results': 'mx.host.example; spf=fail; dmarc=none' },
    })
    const rows = () => one.api.threads(account, { kind: 'role', role: 'inbox' }, 10).rows
    await until(() => rows().length === 1, 'arrived')
    assert.equal(rows()[0]?.mine, false)
    assert.equal(one.engine.store.knows(account, 'accounting@evil.example'), false)
    assert.deepEqual(one.api.contacts(account, 'accounting'), [])
  } finally {
    await one.stop()
  }
})

test('the server that checks my mail is learned from many senders', async () => {
  const seen = (n: number, line: string) => ({
    from: [`S${n}`, `news@s${n}.example`] as [string, string],
    subject: `Mail ${n}`,
    text: 'Hello',
    at: new Date(Date.now() - n * 60_000),
    headers: { 'Authentication-Results': line },
  })
  const good = (n: number) =>
    seen(
      n,
      `mx.host.example; dkim=pass header.d=s${n}.example; dmarc=pass header.from=s${n}.example`,
    )
  const one = await setup({
    INBOX: [
      ...Array.from({ length: 7 }, (_, n) => good(n + 1)),
      seen(8, 'evil.example; dkim=pass header.d=s8.example; dmarc=pass header.from=s8.example'),
    ],
    Sent: [],
  })
  try {
    const account = await one.add()
    await one.ready()
    const rows = one.api.threads(account, { kind: 'role', role: 'inbox' }, 20).rows
    assert.equal(rows.length, 8)
    const head = (n: number) => {
      const row = rows.find((it) => it.subject === `Mail ${n}`)!
      const { id } = one.api.thread(account, row.id)!.messages[0]!
      return one.engine.store.evidence(id)?.head
    }
    assert.equal(head(1)?.dmarc, 'pass')
    assert.equal(head(8)?.dmarc, '')
  } finally {
    await one.stop()
  }
})

test('files stay with their mail and carry the download mark', async () => {
  const letter = (content: string, filename = 'report.pdf') => ({
    from: ['Nora', 'nora@example.com'] as [string, string],
    subject: 'report',
    text: 'see file',
    at: new Date(),
    files: [{ filename, content }],
  })
  const one = await setup({ INBOX: [letter('FIRST')], Sent: [] })
  try {
    const first = await one.add()
    await one.ready()
    const fileIn = (account: number, at = 0) => {
      const row = one.api.threads(account, { kind: 'role', role: 'inbox' }, 5).rows[at]!
      return one.api.thread(account, row.id)!.messages[0]!.attachments[0]!
    }
    const old = fileIn(first)
    await one.api.openAttachment(old.id)
    assert.equal(await readFile(one.opened[0]!, 'utf8'), 'FIRST')
    if (process.platform === 'darwin') {
      const mark = (path: string) =>
        execFileSync('/usr/bin/xattr', ['-p', 'com.apple.quarantine', path]).toString()
      assert.match(mark(one.opened[0]!), /^0081;[0-9a-f]+;Keni Mail;/)
      assert.match(mark(await one.api.saveAttachment(old.id, one.dir)), /Keni Mail/)
    }
    await one.api.removeAccount(first)
    assert.ok(!existsSync(one.opened[0]!))
    assert.deepEqual(await readdir(join(one.dir, 'files')), [])

    const second = await one.add('second@keni.test')
    await one.ready()
    assert.ok(fileIn(second).id > old.id)

    await one.imap.deliver({ ...letter('#!/bin/sh', 'photo\u202egnp.command'), subject: 'run' })
    const inbox = () => one.api.threads(second, { kind: 'role', role: 'inbox' }, 5).rows
    const spam = () => one.api.threads(second, { kind: 'role', role: 'junk' }, 5).rows
    await until(() => inbox().length + spam().length === 2, 'second mail')
    const row = [...inbox(), ...spam()].find((it) => it.subject === 'run')!
    const file = one.api.thread(second, row.id)!.messages[0]!.attachments[0]!
    assert.equal(file.name, 'photognp.command')
    await assert.rejects(one.api.openAttachment(file.id), /doesn’t open/)
    assert.equal(one.opened.length, 1)
  } finally {
    await one.stop()
  }
})

test('a mail that broke the engine is set aside', async () => {
  const one = await setup()
  try {
    const account = await one.add()
    await one.ready()
    const { store } = one.engine
    const breaking = store.setBody.bind(store)
    let hits = 0
    store.setBody = (id, html, text) => {
      if (text.includes('BOOM')) {
        hits++
        throw new Error('broke')
      }
      breaking(id, html, text)
    }
    await one.imap.deliver({
      from: ['X', 'x@odd.example'],
      subject: 'odd',
      text: 'BOOM',
      at: new Date(),
    })
    const row = () => one.api.threads(account, { kind: 'role', role: 'inbox' }, 5).rows[0]
    await until(() => row() && hits > 0, 'first try')
    for (let n = 0; n < 4 && !one.api.thread(account, row()!.id)?.messages[0]?.loaded; n++) {
      one.api.sync(account)
      await new Promise((resolve) => setTimeout(resolve, 900))
    }
    assert.ok(hits <= 2, `tried ${hits} times`)
    assert.match(one.api.thread(account, row()!.id)!.messages[0]!.text, /couldn’t read/)
  } finally {
    await one.stop()
  }
})

const files = async (dir: string) =>
  Promise.all(
    (await readdir(dir)).map((name) => readFile(join(dir, name), 'latin1').catch(() => '')),
  )

async function plainServer(answer: (line: string) => string, hello: string) {
  const heard: string[] = []
  const server = createServer((socket) => {
    socket.on('error', () => {})
    socket.write(hello)
    socket.on('data', (data) => {
      for (const line of data.toString('latin1').split('\r\n').filter(Boolean)) {
        heard.push(line)
        socket.write(answer(line))
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { heard, port: (server.address() as AddressInfo).port, stop: () => server.close() }
}

test('no connection without encryption, except to this computer', async () => {
  const away = { host: 'imap.example.test', port: 143, security: 'none' as const }
  await assert.rejects(() => imapClient(away, { user: ME, pass: PASS }), /without encryption/)
  await assert.rejects(() => smtpTransport(away, { user: ME, pass: PASS }), /without encryption/)
  const h = await setup()
  await assert.rejects(
    h.api.addAccount({
      email: ME,
      name: 'Leni',
      provider: 'custom',
      username: ME,
      password: PASS,
      imap: away,
      smtp: away,
    }),
    /without encryption/,
  )
  assert.equal(h.api.accounts().length, 0)
  await h.stop()
})

test('a server that hides its encryption never gets the password', async () => {
  const imap = await plainServer((line) => {
    const [tag = '*', verb = ''] = line.split(' ')
    const list = /capability/i.test(verb) ? '* CAPABILITY IMAP4rev1 AUTH=PLAIN AUTH=LOGIN\r\n' : ''
    return `${list}${tag} OK done\r\n`
  }, '* OK ready\r\n')
  const smtp = await plainServer(
    (line) => (/^ehlo/i.test(line) ? '250-hi\r\n250 AUTH PLAIN LOGIN\r\n' : '250 ok\r\n'),
    '220 ready\r\n',
  )
  const auth = { user: ME, pass: PASS }
  const client = await imapClient(
    { host: '127.0.0.1', port: imap.port, security: 'starttls' },
    auth,
  )
  client.on('error', () => {})
  await assert.rejects(client.connect())
  client.close()
  const transport = await smtpTransport(
    { host: '127.0.0.1', port: smtp.port, security: 'starttls' },
    auth,
  )
  await assert.rejects(transport.verify())
  transport.close()
  const heard = [...imap.heard, ...smtp.heard].join('\n')
  assert.ok(heard.length > 0)
  assert.doesNotMatch(heard, /login|authenticate|auth /i)
  assert.ok(!heard.includes(PASS))
  assert.ok(!heard.includes(Buffer.from(`\0${ME}\0${PASS}`).toString('base64')))
  imap.stop()
  smtp.stop()
})

test('the client secret is encrypted, also one saved by an older version', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  await chmod(dir, 0o755)
  const old = new Store(join(dir, 'mail.db'))
  old.setSettings({ googleClientSecret: 'old-and-readable', googleClientId: 'some-id' })
  old.close()
  assert.ok((await files(dir)).join().includes('old-and-readable'))
  const flip = (text: string) => [...text].toReversed().join('')
  const engine = await createEngine({
    shop: FREE,
    dir,
    encrypt: async (text) => flip(text),
    decrypt: async (text) => flip(text),
    openExternal: () => {},
    openPath: async () => {},
    emit: () => {},
  })
  const { api } = engine
  if (process.platform !== 'win32') assert.equal((await stat(dir)).mode & 0o777, 0o700)
  assert.equal(api.settings().googleClientSecret, 'saved')
  let text = 'old-and-readable'
  const gone = async () => {
    for (let i = 0; i < 100; i++) {
      if (!(await files(dir)).join().includes(text)) return true
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    return false
  }
  assert.ok(await gone())
  assert.ok((await files(dir)).join().includes(flip('old-and-readable')))
  text = 'new-one'
  assert.equal(api.setSettings({ googleClientSecret: text }).googleClientSecret, 'saved')
  assert.ok(await gone())
  assert.equal(api.setSettings({ googleClientSecret: '' }).googleClientSecret, '')
  await until(() => api.settings().googleClientSecret === '', 'the secret to be removed')
  await engine.close()
  await rm(dir, { recursive: true, force: true })
})
