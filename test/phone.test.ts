import assert from 'node:assert/strict'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { addressesHere } from '../src/engine/phone.ts'
import { qr } from '../src/shared/qr.ts'
import { FREE } from '../src/shared/shop.ts'
import type { EngineEvent } from '../src/shared/types.ts'
import { startImap, startSmtp } from './servers.ts'

const ME = 'leni@keni.test'
const PASS = 'test-password'

async function until(check: () => unknown, label: string, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 15))
  }
  assert.fail(`Timed out: ${label}`)
}

/** What a phone does: it says who it is and waits for the answer. */
function scan(
  link: string,
  { key, device = 'Leni’s phone' }: { key?: Buffer; device?: string } = {},
) {
  const query = new URLSearchParams(link.split('?')[1])
  const real = key ?? Buffer.from(query.get('k')!, 'base64url')
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', real, nonce).setAAD(Buffer.from('keni-sync-1 phone'))
  const said = Buffer.concat([cipher.update(JSON.stringify({ v: 1, device })), cipher.final()])
  const body = Buffer.concat([nonce, said, cipher.getAuthTag()]).toString('base64url')
  const out = request({
    host: query.get('h')!,
    port: query.get('p')!,
    path: '/sync',
    method: 'POST',
    headers: { 'content-length': body.length },
  })
  const answer = new Promise<{ code: number; text: string }>((resolve, reject) => {
    out.on('error', reject)
    out.on('response', async (response) => {
      let text = ''
      for await (const part of response) text += String(part)
      resolve({ code: response.statusCode ?? 0, text })
    })
  })
  answer.catch(() => {})
  out.end(body)
  const open = (text: string) => {
    const all = Buffer.from(text, 'base64url')
    const plain = createDecipheriv('aes-256-gcm', real, all.subarray(0, 12))
    plain.setAAD(Buffer.from('keni-sync-1 computer')).setAuthTag(all.subarray(-16))
    return JSON.parse(
      Buffer.concat([plain.update(all.subarray(12, -16)), plain.final()]).toString(),
    )
  }
  return { answer, open, hangUp: () => out.destroy() }
}

async function start() {
  const imap = await startImap(ME, PASS, { INBOX: [], Sent: [] })
  const smtp = await startSmtp(ME, PASS)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const engine = await createEngine({
    shop: FREE,
    dir,
    hosts: ['127.0.0.1'],
    encrypt: async (text) => Buffer.from(text).toString('base64'),
    decrypt: async (text) => Buffer.from(text, 'base64').toString(),
    openExternal: () => {},
    openPath: async () => {},
    emit: (event) => events.push(event),
  })
  return {
    api: engine.api,
    events,
    states: () => events.flatMap((one) => (one.type === 'phone' ? [one.state] : [])),
    add: () =>
      engine.api.addAccount({
        email: ME,
        name: 'Leni',
        provider: 'custom',
        username: ME,
        password: PASS,
        imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
        smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
      }),
    async stop() {
      await engine.close()
      await Promise.all([imap.stop(), smtp.stop()])
      await rm(dir, { recursive: true, force: true })
    },
  }
}

test('a phone gets the accounts once the user says yes, and nothing before that', async () => {
  const one = await start()
  try {
    await assert.rejects(one.api.phoneCode(), /Add an account first/)
    await one.add()
    await one.api.setSettings({
      googleClientId: 'client',
      googleClientSecret: 'hush',
      undoSeconds: 20,
    })
    const { link, until: ends } = await one.api.phoneCode()
    assert.ok(link.length < 150 && ends > Date.now())
    const phone = scan(link)
    let here = false
    void phone.answer.then(() => (here = true))
    await until(() => one.states().includes('asks'), 'it asks')
    await new Promise((done) => setTimeout(done, 300))
    assert.equal(here, false)
    assert.ok(one.events.some((it) => it.type === 'phone' && it.device === 'Leni’s phone'))

    one.api.answerPhone(true)
    const { code, text } = await phone.answer
    assert.equal(code, 200)
    assert.doesNotMatch(text, /leni|password/i)
    const { accounts, settings } = phone.open(text)
    assert.equal(accounts.length, 1)
    assert.equal(accounts[0].email, ME)
    assert.deepEqual(accounts[0].secret, { kind: 'password', password: PASS })
    assert.equal(settings.googleClientSecret, 'hush')
    assert.equal(settings.undoSeconds, 20)
    for (const name of ['ai', 'aiServers', 'aiCloud', 'look']) assert.ok(!(name in settings), name)
    await until(() => one.states().at(-1) === 'synced', 'synced')
    assert.ok(!JSON.stringify(one.events).includes(PASS))
    // The code is used up.
    await assert.rejects(scan(link).answer)
  } finally {
    await one.stop()
  }
})

test('a no, a wrong key and a phone that leaves get nothing', async () => {
  const one = await start()
  try {
    await one.add()
    const first = await one.api.phoneCode()
    const refused = scan(first.link)
    await until(() => one.states().includes('asks'), 'it asks')
    one.api.answerPhone(false)
    assert.deepEqual(await refused.answer, { code: 403, text: '' })
    await until(() => one.states().at(-1) === 'over', 'the code is over')
    await assert.rejects(scan(first.link).answer)

    // A phone that hangs up takes its question along, and can come back with the same code.
    const second = await one.api.phoneCode()
    const gone = scan(second.link)
    await until(() => one.states().at(-1) === 'asks', 'it asks again')
    gone.hangUp()
    await until(() => one.states().at(-1) === 'left', 'nobody asks anymore')
    one.api.answerPhone(true)
    const back = scan(second.link, { device: 'Another\n\u0000one' })
    await until(() => one.states().at(-1) === 'asks', 'it is back')
    assert.ok(one.events.some((it) => it.type === 'phone' && it.device === 'Anotherone'))
    // Another code closes this one, also while it asks.
    const third = await one.api.phoneCode()
    await assert.rejects(back.answer)

    const asked = one.states().length
    for (let nth = 0; nth < 5; nth++)
      assert.equal((await scan(third.link, { key: randomBytes(32) }).answer).code, 403)
    await until(() => one.states().at(-1) === 'over', 'too many wrong ones')
    assert.equal(one.states().length, asked + 1)
    await assert.rejects(scan(third.link).answer)

    const last = await one.api.phoneCode()
    one.api.closePhone()
    await assert.rejects(scan(last.link).answer)
  } finally {
    await one.stop()
  }
})

test('only addresses at home stand in the code', () => {
  const net = (address: string, internal = false) =>
    [{ address, internal, family: 'IPv4' }] as unknown as NodeJS.Dict<never[]>[string]
  const all = {
    Loopback: net('127.0.0.1', true),
    'vEthernet (WSL)': net('172.20.0.1'),
    Ethernet: net('84.12.3.4'),
    'Wi-Fi': net('192.168.1.20'),
  }
  assert.deepEqual(addressesHere(all as never), ['192.168.1.20', '172.20.0.1'])
})

test('the code is a real QR code', () => {
  // "HELLO" in the smallest size, with the first mask, as two other programs draw it.
  const small = qr('HELLO', 0)
  assert.equal(small.length, 21)
  const long = qr(`keni-mail://sync?v=1&p=65535&k=${'a'.repeat(43)}&h=192.168.178.120,192.168.56.1`)
  assert.equal(long.length % 4, 1)
  assert.ok(long.length <= 57)
  assert.equal(qr('HELLO', undefined, 8).length, 49)
  assert.throws(() => qr('x'.repeat(2000)), /too long/)
})
