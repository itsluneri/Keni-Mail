import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { createLicense } from '../src/engine/license.ts'
import type { NewAccount } from '../src/shared/types.ts'
import { startImap, startSmtp } from './servers.ts'

const ORG = '11111111-2222-4333-8444-555555555555'
const KEY = 'MONO-1C285B2D-6CE6-4BC7-B8BE-ADB6A7E304DA'
const DAY = 86_400_000

type Call = { path: string; body: Record<string, unknown> }
type Reply = [number, unknown?]

const missing: Reply = [404, { error: 'ResourceNotFound', detail: 'Not found' }]
const granted = {
  status: 'granted',
  display_key: '****-E304DA',
  limit_activations: 3,
  key: KEY,
}

async function shop(answer: (call: Call) => Reply) {
  const calls: Call[] = []
  const server = createServer((request, response) => {
    let text = ''
    request.on('data', (part) => (text += part))
    request.on('end', () => {
      const call = {
        path: request.url?.split('/').at(-1) ?? '',
        body: JSON.parse(text) as Call['body'],
      }
      calls.push(call)
      const [status, data] = answer(call)
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(data === undefined ? '' : JSON.stringify(data))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return { api, calls, stop: () => new Promise((done) => server.close(done)) }
}

function license(api: string, organization = ORG) {
  let kept = ''
  const flip = async (text: string) => [...text].toReversed().join('')
  const it = createLicense({
    api,
    organization,
    label: 'Mac',
    read: () => kept,
    write: (value) => (kept = value),
    encrypt: flip,
    decrypt: flip,
    changed: () => {},
  })
  return { ...it, kept: () => kept }
}

test('a key is activated, kept encrypted and given back', async () => {
  const polar = await shop(({ path }) =>
    path === 'activate' ? [200, { id: 'activation-1', license_key: granted }] : [204],
  )
  const it = license(polar.api)
  assert.equal(it.info().state, 'none')
  const now = await it.activate(`  ${KEY}\n`)
  assert.deepEqual([now.state, now.key], ['active', '****-E304DA'])
  assert.deepEqual(polar.calls[0], {
    path: 'activate',
    body: { key: KEY, organization_id: ORG, label: 'Mac' },
  })
  assert.ok(!it.kept().includes(KEY))
  assert.ok(!it.kept().includes('activation-1'))
  assert.equal((await it.remove()).state, 'none')
  assert.deepEqual(polar.calls[1]?.body, {
    key: KEY,
    organization_id: ORG,
    activation_id: 'activation-1',
  })
  assert.equal(it.kept(), '')
  await polar.stop()
})

test('a key that can’t be used says why', async () => {
  let reply: Reply = missing
  let second: Reply = missing
  const polar = await shop(({ path }) => (path === 'activate' ? reply : second))
  const it = license(polar.api)
  await assert.rejects(it.activate('short'), /doesn’t look like/)
  await assert.rejects(it.activate('x'.repeat(300)), /doesn’t look like/)
  assert.equal(polar.calls.length, 0)
  await assert.rejects(it.activate(KEY), /doesn’t exist/)
  reply = [422, { detail: [] }]
  await assert.rejects(it.activate(KEY), /doesn’t look like/)
  reply = [500]
  await assert.rejects(it.activate(KEY), /didn’t answer properly/)
  reply = [404, { detail: 'This version is gone' }]
  await assert.rejects(it.activate(KEY), /didn’t answer properly/)
  reply = [403, { error: 'NotPermitted' }]
  await assert.rejects(it.activate(KEY), /isn’t valid anymore/)
  second = [200, granted]
  await assert.rejects(it.activate(KEY), /used on 3 of 3 devices/)
  assert.equal(it.info().state, 'none')
  second = [200, { ...granted, limit_activations: null }]
  assert.equal((await it.activate(KEY)).state, 'active')
  await polar.stop()
  await assert.rejects(license(polar.api).activate(KEY), /can’t be reached/)
  await assert.rejects(license(polar.api, '').activate(KEY), /isn’t connected/)
})

test('only a clear answer from the shop ends a license', async () => {
  let reply: Reply = [200, { id: 'activation-1', license_key: granted }]
  const polar = await shop(() => reply)
  const it = license(polar.api)
  await it.activate(KEY)
  const at = (days: number) => Date.now() + days * DAY
  await it.check(at(1))
  assert.equal(polar.calls.length, 1)
  for (const odd of [[500], [429], [404, { detail: 'gone' }], [404], [200, {}], [403]] as Reply[]) {
    reply = odd
    await it.check(at(4))
    assert.equal(it.info().state, 'active')
  }
  reply = missing
  await it.check(at(4))
  assert.equal(it.info().state, 'ended')
  reply = [200, granted]
  await it.check(at(8))
  assert.equal(it.info().state, 'active')
  await polar.stop()
  await it.check(at(12))
  assert.equal(it.info().state, 'active')
  await assert.rejects(it.remove(), /can’t be reached/)
  assert.equal(it.info().state, 'active')
})

test('the license survives a restart and its key is not readable on disk', async () => {
  const polar = await shop(() => [200, { id: 'activation-1', license_key: granted }])
  const dir = await mkdtemp(join(tmpdir(), 'mono-mail-'))
  const start = () =>
    createEngine({
      dir,
      encrypt: async (text) => Buffer.from(text).toString('base64'),
      decrypt: async (text) => Buffer.from(text, 'base64').toString(),
      openExternal: () => {},
      openPath: async () => {},
      emit: () => {},
      shop: { api: polar.api, organization: ORG },
    })
  const one = await start()
  await one.api.activateLicense(KEY)
  assert.ok(!JSON.stringify(one.api.settings()).includes('E304DA'))
  await one.close()
  const two = await start()
  assert.equal(two.api.license().state, 'active')
  await two.close()
  const files = await Promise.all(
    (await readdir(dir)).map((name) => readFile(join(dir, name)).catch(() => '')),
  )
  assert.ok(!files.some((data) => data.includes(KEY)))
  await polar.stop()
  await rm(dir, { recursive: true, force: true })
})

test('without a license nothing opens, with one everything does', async () => {
  const me = 'leni@monomail.test'
  const imap = await startImap(me, 'pass', {
    INBOX: [{ from: ['Nora', 'nora@example.com'], subject: 'Hi', text: 'Hello', at: new Date() }],
    Sent: [],
  })
  const smtp = await startSmtp(me, 'pass')
  let alive = true
  const polar = await shop(({ path }) => {
    if (path === 'activate') return [200, { id: 'activation-1', license_key: granted }]
    if (path === 'deactivate') return [204]
    if (path === 'devices') return [200, { used: 2, limit: 3 }]
    return alive ? [200, granted] : missing
  })
  const dir = await mkdtemp(join(tmpdir(), 'mono-mail-'))
  const start = (organization: string) =>
    createEngine({
      dir,
      encrypt: async (text) => text,
      decrypt: async (text) => text,
      openExternal: () => {},
      openPath: async () => {},
      emit: () => {},
      shop: { api: polar.api, organization, devices: `${polar.api}/devices` },
    })
  const account: NewAccount = {
    email: me,
    name: '',
    provider: 'custom',
    username: me,
    password: 'pass',
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
  }
  const inbox = { kind: 'role', role: 'inbox' } as const
  const wait = async (check: () => unknown) => {
    for (let n = 0; !check(); n++) {
      if (n > 400) assert.fail('Timed out')
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }

  const free = await start('')
  assert.equal(free.api.license().needed, false)
  const id = await free.api.addAccount(account)
  await wait(() => free.api.threads(id, inbox, 5).rows.length)
  await free.close()

  const locked = await start(ORG)
  assert.equal(locked.api.license().needed, true)
  assert.throws(() => locked.api.threads(id, inbox, 5), /needs a license/)
  assert.throws(() => locked.api.sync(id), /needs a license/)
  assert.throws(() => void locked.api.addAccount(account), /needs a license/)
  assert.equal(locked.api.accounts()[0]?.state, 'connecting')
  const license = await locked.api.activateLicense(KEY)
  assert.deepEqual([license.state, license.used, license.limit], ['active', 2, 3])
  assert.equal(locked.api.threads(id, inbox, 5).rows.length, 1)
  await wait(() => locked.api.accounts()[0]?.state === 'ready')
  await locked.api.removeLicense()
  assert.throws(() => locked.api.threads(id, inbox, 5), /needs a license/)
  await locked.api.activateLicense(KEY)
  await locked.close()

  const again = await start(ORG)
  await wait(() => again.api.accounts()[0]?.state === 'ready')
  await again.close()
  alive = false
  await polar.stop()
  const offline = await start(ORG)
  assert.equal(offline.api.threads(id, inbox, 5).rows.length, 1)
  await offline.close()
  await Promise.all([imap.stop(), smtp.stop()])
  await rm(dir, { recursive: true, force: true })
})
