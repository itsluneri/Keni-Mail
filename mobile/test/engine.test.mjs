// The mail engine as the phone runs it, against mail servers that are only made for this.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { startImap, startSmtp } from '../../test/servers.ts'
import { createEngine } from '../../src/engine/engine.ts'
import { FREE } from '../../src/shared/shop.ts'
import { core } from './core.mjs'
import { fetchAll, placeIn } from '../src/data/sync.ts'
import { phone } from './platform.mjs'

const { SMTPServer } = createRequire(new URL('../../package.json', import.meta.url))('smtp-server')
const { adopt, start } = core
const ME = 'leni@keni.test'
const PASS = 'test-password'
const ago = (minutes) => new Date(Date.now() - minutes * 60_000)

async function until(check, label, ms = 4000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const found = await check()
    if (found) return found
    await new Promise((done) => setTimeout(done, 25))
  }
  assert.fail(`Timed out: ${label}`)
}
const mail = (subject, at, more = {}) => ({
  from: ['Nora', 'nora@example.com'],
  subject,
  text: `About ${subject}.`,
  at: ago(at),
  ...more,
})
const draft = (accountId, more) => ({
  id: 'd1',
  accountId,
  to: [],
  cc: [],
  bcc: [],
  subject: '',
  html: '',
  quote: '',
  files: [],
  inReplyTo: '',
  references: '',
  threadId: '',
  serverId: 0,
  state: 'draft',
  sendAt: 0,
  updated: Date.now(),
  error: '',
  ...more,
})

async function setup(boxes, smtpPlace) {
  const imap = await startImap(ME, PASS, boxes)
  const smtp = smtpPlace ?? (await startSmtp(ME, PASS))
  const dir = (await mkdtemp(join(tmpdir(), 'keni-phone-'))).replaceAll('\\', '/')
  const events = []
  const given = {
    platform: phone(),
    dir,
    encrypt: async (text) => Buffer.from(text).toString('base64'),
    decrypt: async (text) => Buffer.from(text, 'base64').toString(),
    openExternal: () => {},
    openPath: async () => {},
    emit: (event) => events.push(event),
  }
  const servers = {
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: smtp.security ?? 'none' },
  }
  return {
    imap,
    smtp,
    events,
    given,
    servers,
    async stop(engine) {
      await engine.close()
      await Promise.all([imap.stop(), smtp.stop()])
      await rm(dir, { recursive: true, force: true }).catch(() => {})
    },
  }
}
const account = (servers) => ({
  email: ME,
  name: 'Leni',
  provider: 'custom',
  username: ME,
  password: PASS,
  ...servers,
})
const ready = (engine) => until(() => engine.api.accounts()[0]?.state === 'ready', 'sync')
const inbox = (engine, id) => engine.api.threads(id, { kind: 'role', role: 'inbox' }, 50).rows

test('reads, finds, moves and hears about new mail', async () => {
  const all = await setup({
    INBOX: [
      mail('Lunch', 30),
      mail('Grüße aus Köln', 20, { text: 'Schöne Grüße! Kommst du am 3. um 14 Uhr?' }),
      mail('Pictures', 10, {
        html: '<p>Look at <b>this</b></p>',
        files: [{ filename: 'note.txt', content: 'hello file' }],
      }),
    ],
  })
  const engine = await start(all.given)
  const id = await engine.api.addAccount(account(all.servers))
  await ready(engine)
  await until(() => inbox(engine, id).length === 3, 'three mails')
  await until(() => inbox(engine, id).every((one) => one.snippet), 'texts')
  const koeln = inbox(engine, id).find((one) => one.subject === 'Grüße aus Köln')
  assert.match(koeln.snippet, /Schöne Grüße/)
  const found = engine.api.threads(id, { kind: 'search', query: 'grüße' }, 50).rows
  assert.equal(found.length, 1)

  const pictures = engine.api.thread(id, inbox(engine, id).find((one) => one.subject === 'Pictures').id)
  assert.match(pictures.messages[0].html, /<b>this<\/b>/)
  assert.equal(pictures.messages[0].attachments[0].name, 'note.txt')
  const dir = `${all.given.dir}/out`
  all.given.platform.files.folder(dir)
  const saved = await engine.api.saveAttachment(pictures.messages[0].attachments[0].id, dir)
  assert.equal(Buffer.from(await all.given.platform.files.read(saved)).toString(), 'hello file')

  const undo = engine.api.act([koeln.id], 'archive')
  await until(() => all.imap.count('Archive') === 1, 'archived on the server')
  engine.api.undo(undo)
  await until(() => all.imap.count('INBOX') === 3, 'back on the server')

  await all.imap.deliver(mail('Fresh', 0))
  await until(() => inbox(engine, id)[0]?.subject === 'Fresh', 'new mail')
  await until(() => all.events.some((one) => one.type === 'notify' && one.body === 'Fresh'), 'told')
  await all.stop(engine)
})

test('sends with a file, and keeps a copy', async () => {
  const all = await setup({ INBOX: [mail('Question', 5)] })
  const engine = await start(all.given)
  const id = await engine.api.addAccount(account(all.servers))
  await ready(engine)
  const path = `${all.given.dir}/plan.txt`
  await writeFile(path, 'the plan')
  const files = [{ name: 'plan.txt', path, size: 8 }]
  engine.api.saveDraft(
    draft(id, { to: [{ name: 'Nora', address: 'nora@example.com' }], subject: 'Söme plan', html: '<div>Hi Nora</div>', files }),
  )
  await engine.api.send('d1', Date.now())
  const [out] = await until(() => all.smtp.received.length && all.smtp.received, 'sent').catch(
    (error) => {
      console.log(all.events.filter((one) => one.type === 'sent'))
      throw error
    },
  )
  assert.deepEqual(out.to, ['nora@example.com'])
  assert.match(out.raw, /Subject: =\?UTF-8\?/i)
  assert.match(out.raw, new RegExp(Buffer.from('the plan').toString('base64')))
  await until(() => all.imap.count('Sent') === 1, 'copy in Sent')
  await all.stop(engine)
})

for (const secure of [true, false])
  test(`sends encrypted, ${secure ? 'from the start' : 'with STARTTLS'}`, async () => {
    const received = []
    const server = new SMTPServer({
      secure,
      onAuth: (auth, _session, done) => done(null, { user: auth.username }),
      onData(stream, session, done) {
        stream.resume()
        stream.on('end', () => {
          received.push(session.secure)
          done()
        })
      },
    })
    server.on('error', () => {})
    await new Promise((done) => server.listen(0, '127.0.0.1', done))
    const all = await setup({ INBOX: [] }, {
      port: server.server.address().port,
      security: secure ? 'tls' : 'starttls',
      stop: () => new Promise((done) => server.close(done)),
    })
    const engine = await start(all.given)
    const id = await engine.api.addAccount(account(all.servers))
    await ready(engine)
    engine.api.saveDraft(draft(id, { to: [{ name: '', address: 'nora@example.com' }], subject: 'x', html: 'x' }))
    await engine.api.send('d1', Date.now())
    await until(() => received.length, 'sent')
    assert.deepEqual(received, [true])
    await all.stop(engine)
  })

test('takes over the accounts of the computer', async () => {
  const all = await setup({ INBOX: [mail('Hello', 5)] })
  const handed = {
    ...account(all.servers),
    auth: 'password',
    signature: '<div>Leni</div>',
    aliases: [{ name: 'Leni', address: 'hi@keni.test' }],
    secret: { kind: 'password', password: PASS },
  }
  assert.equal(await adopt(all.given, [handed], { followDays: 5 }), 1)
  assert.equal(await adopt(all.given, [handed], {}), 0)
  const engine = await start(all.given)
  await ready(engine)
  const [one] = engine.api.accounts()
  assert.equal(one.signature, '<div>Leni</div>')
  assert.equal(one.aliases[0].address, 'hi@keni.test')
  assert.equal(engine.api.settings().followDays, 5)
  await until(() => inbox(engine, one.id).length === 1, 'its mail')
  await all.stop(engine)
})

test('the computer hands an account to the phone, which gets the mail by itself', async () => {
  const all = await setup({ INBOX: [mail('Hello', 5)] })
  const dir = await mkdtemp(join(tmpdir(), 'keni-desk-'))
  const said = []
  const desk = await createEngine({
    ...all.given,
    dir,
    hosts: ['127.0.0.1'],
    shop: FREE,
    emit: (event) => event.type === 'phone' && said.push(event.state),
  })
  await desk.api.addAccount(account(all.servers))
  const { link } = await desk.api.phoneCode()
  const waits = fetchAll(all.given.platform.wire, placeIn(link), 'Leni’s phone', all.given.platform.random)
  await until(() => said.includes('asks'), 'the question')
  desk.api.answerPhone(true)
  const { accounts, settings } = await waits
  assert.equal(accounts.length, 1)
  assert.equal(accounts[0].secret.password, PASS)
  await until(() => said.includes('synced'), 'synced')
  await desk.close()

  await adopt(all.given, accounts, settings)
  const engine = await start(all.given)
  await ready(engine)
  await until(() => inbox(engine, 0)[0]?.subject === 'Hello', 'its mail')
  await all.stop(engine)
  await rm(dir, { recursive: true, force: true }).catch(() => {})
})

test('says what is wrong with a password', async () => {
  const all = await setup({ INBOX: [] })
  const engine = await start(all.given)
  await assert.rejects(engine.api.addAccount({ ...account(all.servers), password: 'wrong' }), /password/)
  await all.stop(engine)
})
