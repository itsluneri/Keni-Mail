import assert from 'node:assert/strict'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { createServers, webOf, wordsOf } from '../src/engine/servers.ts'
import type { AiServer } from '../src/shared/types.ts'
import { DAY, person, start, until } from './stage.ts'

const TOOLS = [
  {
    name: 'find-note',
    description: 'Finds a note.',
    inputSchema: { type: 'object', properties: { words: { type: 'string' } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'add-note',
    title: 'Add a note',
    description: 'Adds a note.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
  },
]

const bodyOf = async (request: IncomingMessage) => {
  let text = ''
  for await (const part of request) text += String(part)
  return text
}

/** A small server for notes. With `locked` one has to sign in or bring a key. */
async function notes({ locked = false } = {}) {
  const added: string[] = []
  const calls: string[] = []
  const pass = 'pass-1'
  let base = ''
  const server = createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url ?? '/', base)
    const body = await bodyOf(request)
    const send = (status: number, data?: unknown, headers = {}) =>
      response
        .writeHead(status, { 'content-type': 'application/json', ...headers })
        .end(data === undefined ? '' : JSON.stringify(data))
    if (pathname.startsWith('/.well-known/oauth-protected-resource'))
      return send(200, { resource: `${base}/mcp`, authorization_servers: [base] })
    if (pathname.startsWith('/.well-known/oauth-authorization-server'))
      return send(200, {
        issuer: base,
        authorization_endpoint: `${base}/authorize`,
        token_endpoint: `${base}/token`,
        registration_endpoint: `${base}/register`,
        response_types_supported: ['code'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
      })
    if (pathname === '/register')
      return send(201, { ...(JSON.parse(body) as object), client_id: 'keni-1' })
    if (pathname === '/authorize') {
      const back = new URL(searchParams.get('redirect_uri')!)
      back.searchParams.set('code', 'code-1')
      back.searchParams.set('state', searchParams.get('state') ?? '')
      return void response.writeHead(302, { location: back.href }).end()
    }
    if (pathname === '/token')
      return new URLSearchParams(body).get('code') === 'code-1'
        ? send(200, { access_token: pass, token_type: 'Bearer', expires_in: 3600 })
        : send(400, { error: 'invalid_grant' })
    if (pathname !== '/mcp') return send(404)
    if (locked && request.headers.authorization !== `Bearer ${pass}`)
      return send(401, undefined, {
        'www-authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"`,
      })
    if (request.method !== 'POST') return send(405)
    const asked = JSON.parse(body) as {
      id?: number
      method: string
      params?: { name?: string; arguments?: Record<string, string>; protocolVersion?: string }
    }
    if (asked.id === undefined) return send(202)
    calls.push(asked.method)
    const answer = (result: unknown) => send(200, { jsonrpc: '2.0', id: asked.id, result })
    if (asked.method === 'initialize')
      return answer({
        protocolVersion: asked.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'notes', version: '1' },
      })
    if (asked.method === 'tools/list') return answer({ tools: TOOLS })
    if (asked.method === 'tools/call') {
      const { name, arguments: given = {} } = asked.params ?? {}
      if (name === 'add-note') added.push(given.text ?? '')
      const text = name === 'add-note' ? 'Added.' : 'The door code is 4711.'
      return answer({ content: [{ type: 'text', text }] })
    }
    return send(200, {
      jsonrpc: '2.0',
      id: asked.id,
      error: { code: -32601, message: 'Method not found' },
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    at: `${base}/mcp`,
    added,
    calls,
    pass,
    stop: () =>
      new Promise<void>((done) => {
        server.close(() => done())
        server.closeAllConnections()
      }),
  }
}

function open(list: AiServer[], openExternal: (url: string) => void = () => {}) {
  const kept = new Map<number, string>()
  const servers = createServers({
    list: () => list,
    read: async (id) => kept.get(id) ?? '',
    write: async (id, text) => void (text ? kept.set(id, text) : kept.delete(id)),
    openExternal,
  })
  return { servers, kept }
}

test('a command is taken apart, and addresses have to be safe', () => {
  assert.deepEqual(wordsOf('npx -y "my server" --all'), ['npx', '-y', 'my server', '--all'])
  assert.equal(webOf('npx notes'), null)
  assert.equal(webOf('https://mcp.example.com/mcp')?.hostname, 'mcp.example.com')
  assert.ok(webOf('http://localhost:3000/mcp'))
  assert.throws(() => webOf('http://mcp.example.com/mcp'), /https/)
})

test('tools of a server are found, called and left out when it is off', async () => {
  const one = await notes()
  const list = [{ id: 1, name: 'My Notes', at: one.at, on: true }]
  const { servers } = open(list)
  try {
    assert.deepEqual(await servers.check(1), { state: 'ready', tools: 2, why: '' })
    const [find, add] = await servers.tools()
    assert.equal(find!.info.function.name, 'my_notes__find-note')
    assert.deepEqual([find!.reads, add!.reads], [true, false])
    const { signal } = new AbortController()
    assert.deepEqual(await find!.run({ words: 'door' }, signal), {
      text: 'The door code is 4711.',
      bad: false,
    })
    list[0]!.on = false
    assert.equal((await servers.tools()).length, 0)
    list.push({ id: 2, name: 'Gone', at: 'http://127.0.0.1:9/mcp', on: true })
    assert.equal((await servers.tools()).length, 0, 'one that is down is left out')
    assert.equal((await servers.check(2)).state, 'failed')
  } finally {
    servers.close()
    await one.stop()
  }
})

test('one that is locked asks for a sign-in in the browser, or takes a key', async () => {
  const one = await notes({ locked: true })
  const list = [{ id: 1, name: 'Notes', at: one.at, on: true }]
  const opened: string[] = []
  const { servers, kept } = open(list, (url) => {
    opened.push(url)
    // The browser goes there and comes back.
    void fetch(url)
  })
  try {
    assert.equal((await servers.check(1)).state, 'signin')
    assert.equal(opened.length, 0, 'nothing opens by itself')
    assert.deepEqual(await servers.signIn(1), { state: 'ready', tools: 2, why: '' })
    assert.equal(opened.length, 1)
    assert.match(kept.get(1)!, /pass-1/)
    assert.equal((await servers.key(1, 'wrong')).state, 'signin')
    assert.equal((await servers.key(1, one.pass)).state, 'ready')
    await servers.forget([1])
    assert.equal(kept.size, 0)
  } finally {
    servers.close()
    await one.stop()
  }
})

test('the AI in the app uses it, and asks before it changes something there', async () => {
  const it = await notes()
  const one = await start(
    ({ messages, format, tools }) => {
      if (format) return { text: '{"lines":["Nora asks about the door."]}' }
      const last = messages.at(-1)!
      if (last.role === 'user' && last.content.includes('code')) {
        assert.equal(tools?.length, 11)
        return { calls: [{ name: 'notes__find-note', arguments: { words: 'door' } }] }
      }
      if (last.role === 'user')
        return { calls: [{ name: 'notes__add-note', arguments: { text: 'Call Nora' } }] }
      return { text: last.content.slice(0, 200) }
    },
    { INBOX: [person('Nora', 'The door', 'What was the code?', DAY)] },
  )
  try {
    await one.api.setSettings({
      ai: true,
      aiAhead: false,
      aiServers: [{ id: 1, name: 'Notes', at: it.at, on: true }],
    })
    await until(async () => (await one.api.local()).state === 'ready', 'ready')

    one.api.say('What is the code?', '')
    await until(() => !one.api.chat().busy, 'an answer')
    assert.equal(one.last().text, 'The door code is 4711.')
    assert.equal(one.api.asks().length, 0, 'looking something up is fine')

    one.api.say('Remind me to call Nora', '')
    await until(() => one.api.asks().length, 'a question')
    const [ask] = one.api.asks()
    assert.equal(ask!.title, 'Add a note in Notes')
    assert.deepEqual(ask!.lines, ['text: Call Nora'])
    assert.equal(it.added.length, 0)
    one.api.answerAsk(ask!.id, false)
    await until(() => !one.api.chat().busy, 'the end')
    assert.equal(it.added.length, 0, 'a no is a no')

    one.api.say('Remind me to call Nora', '')
    await until(() => one.api.asks().length, 'another question')
    one.api.answerAsk(one.api.asks()[0]!.id, true)
    await until(() => !one.api.chat().busy, 'the end')
    assert.deepEqual(it.added, ['Call Nora'])

    const asked = () => one.ollama.asked.length
    const { id } = one.find('The door')!
    assert.deepEqual(await one.api.brief(id, 'sum'), ['Nora asks about the door.'])
    const before = asked()
    assert.deepEqual(await one.api.brief(id, 'sum'), ['Nora asks about the door.'])
    assert.equal(asked(), before, 'the same is not asked twice')
  } finally {
    await one.stop()
    await it.stop()
  }
})
