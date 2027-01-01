import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import { ENDPOINTS } from '../src/engine/oauth.ts'
import { startImap } from './servers.ts'

const ME = 'leni@keni.test'
const asked: Record<string, string>[] = []
let imap: Awaited<ReturnType<typeof startImap>>
let engine: Awaited<ReturnType<typeof createEngine>>
let dir = ''
let next = 'first-token'
let challenge = ''
let visit: (url: URL) => void

const tokens = createServer(async (request, response) => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  const form = Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()))
  asked.push(form)
  const honest =
    form.grant_type === 'refresh_token' ||
    createHash('sha256')
      .update(form.code_verifier ?? '')
      .digest('base64url') === challenge
  response.writeHead(honest ? 200 : 400, { 'content-type': 'application/json' })
  response.end(
    JSON.stringify(
      honest
        ? { access_token: next, refresh_token: 'keep-me', expires_in: 3600 }
        : { error: 'invalid_grant', error_description: 'The verifier is wrong.' },
    ),
  )
})

before(async () => {
  imap = await startImap(
    ME,
    'unused',
    {
      INBOX: [{ from: ['Nora', 'nora@example.com'], subject: 'Hi', text: 'Hello', at: new Date() }],
    },
    { token: 'first-token' },
  )
  await new Promise<void>((resolve) => tokens.listen(0, '127.0.0.1', resolve))
  ENDPOINTS.outlook.token = `http://127.0.0.1:${(tokens.address() as AddressInfo).port}/token`
  ENDPOINTS.outlook.imap = { host: '127.0.0.1', port: imap.port, security: 'none' }
  dir = await mkdtemp(join(tmpdir(), 'keni-mail-signin-'))
  engine = await createEngine({
    shop: FREE,
    dir,
    encrypt: async (text) => text,
    decrypt: async (text) => text,
    openExternal: (url) => visit(new URL(url)),
    openPath: async () => {},
    emit: () => {},
  })
})

after(async () => {
  await engine.close()
  await imap.stop()
  tokens.close()
  await rm(dir, { recursive: true, force: true })
})

const add = () => engine.api.addOAuth({ email: ME, name: 'Leni', provider: 'outlook' })
const answer = (url: URL, query: Record<string, string>) => {
  challenge = url.searchParams.get('code_challenge') ?? ''
  return fetch(`${url.searchParams.get('redirect_uri')}/?${new URLSearchParams(query)}`)
}

test('Microsoft sign-in asks for a client ID first', async () => {
  await assert.rejects(add(), /client ID/)
  engine.api.setSettings({ microsoftClientId: 'client-1' })
})

test('forged answers are ignored and the real one still counts', async () => {
  const statuses: number[] = []
  visit = async (url) => {
    const state = url.searchParams.get('state') ?? ''
    for (const query of [
      { code: 'abc', state: 'forged' },
      { error: 'access_denied' },
      { code: 'x' },
    ] as Record<string, string>[])
      statuses.push((await answer(url, query)).status)
    assert.equal(asked.length, 0)
    await answer(url, { error: 'access_denied', state })
  }
  await assert.rejects(add(), /cancelled/)
  assert.deepEqual(statuses, [404, 404, 404])
  assert.equal(asked.length, 0)
})

test('signing in opens the mailbox, and an old token is renewed', async () => {
  visit = (url) => {
    assert.equal(url.host, 'login.microsoftonline.com')
    assert.equal(url.searchParams.get('client_id'), 'client-1')
    void answer(url, { code: 'abc', state: url.searchParams.get('state') ?? '' })
  }
  const id = await add()
  assert.equal(asked.at(-1)?.code, 'abc')
  const until = async (check: () => boolean) => {
    for (let n = 0; n < 200 && !check(); n++) await new Promise((done) => setTimeout(done, 25))
    assert.ok(check())
  }
  await until(() => engine.api.counts(id).inbox === 1)

  next = 'second-token'
  imap.setToken('second-token')
  const before = asked.length
  engine.api.reconnect(id)
  await until(() => asked.length > before && engine.api.accounts()[0]?.state === 'ready')
  assert.equal(asked.at(-1)?.grant_type, 'refresh_token')
  assert.equal(asked.at(-1)?.refresh_token, 'keep-me')
})
