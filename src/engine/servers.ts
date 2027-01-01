import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type {
  OAuthClientProvider,
  OAuthDiscoveryState,
  StoredOAuthClientInformation,
  StoredOAuthTokens,
  Client,
} from '@modelcontextprotocol/client'
import type { AiServer, ServerState } from '../shared/types.ts'
import type { ToolInfo } from './brain.ts'

/** So many tools of all servers together. A small model gets lost with more of them. */
const MOST = 40
const WAIT = 12_000
const CALL = 60_000
const ABOUT = 400
/** Where the browser comes back to after a sign-in. Servers remember this address. */
const HOME = { port: 38272, path: '/mcp' }

export type Tool = {
  info: ToolInfo
  /** The name somebody gave the server, and what the tool calls itself. */
  server: string
  title: string
  /** It says that it only looks things up. */
  reads: boolean
  run(input: unknown, signal: AbortSignal): Promise<{ text: string; bad: boolean }>
}

type Kept = {
  key?: string
  client?: StoredOAuthClientInformation
  tokens?: StoredOAuthTokens
}

type Open = { at: string; client: Client; tools: Tool[] }

const plain = (text: string) => text.replace(/\p{Cc}/gu, ' ').trim()

/** `npx "my server" --all` in its parts. */
export const wordsOf = (line: string) =>
  [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((one) => one[1] ?? one[2] ?? one[3] ?? '')

/** An address on the web has to be safe, one on this computer doesn't. */
export function webOf(at: string) {
  const url = URL.parse(at)
  if (!url || !/^https?:$/.test(url.protocol)) return null
  const near = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)
  if (url.protocol === 'http:' && !near)
    throw new Error('This address isn’t safe. It has to start with https.')
  return url
}

const named = (server: string, tool: string) =>
  `${server
    .toLowerCase()
    .replace(/[^a-z\d]+/g, '_')
    .slice(0, 20)}__${tool.replace(/[^\w-]+/g, '_')}`.slice(0, 64)

const DONE = `<!doctype html><meta charset="utf-8"><title>Keni Mail</title>
<style>body{font:15px/24px Segoe UI,-apple-system,sans-serif;display:grid;place-content:center;height:100vh;margin:0;text-align:center}</style>
<div><strong>You’re signed in</strong><p>You can close this tab and go back to Keni Mail.</p></div>`

/** Waits until the browser comes back, and gives what it brought along. */
async function comesBack(state: string) {
  const server = createServer()
  await new Promise<void>((done, fail) => {
    server.once('error', () => fail(new Error('Another sign-in is still open. Finish it first.')))
    server.listen(HOME.port, 'localhost', done)
  })
  const close = () => {
    server.close()
    server.closeAllConnections()
  }
  const back = new Promise<URLSearchParams>((done, fail) => {
    const timer = setTimeout(() => fail(new Error('Sign-in took too long. Try again.')), 5 * 60_000)
    timer.unref()
    server.on('request', (request, response) => {
      const url = URL.parse(request.url ?? '/', 'http://localhost')
      if (url?.pathname !== HOME.path || url.searchParams.get('state') !== state)
        return void response.writeHead(404).end()
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(DONE)
      clearTimeout(timer)
      if (url.searchParams.has('code')) done(url.searchParams)
      else fail(new Error('Sign-in was cancelled.'))
    })
  }).finally(close)
  // Somebody may stop waiting for it before it is there.
  back.catch(() => {})
  return { back, close }
}

/** The MCP servers somebody has added, for the AI inside the app. They are only opened once it is asked something. */
export function createServers(deps: {
  list(): AiServer[]
  read(id: number): Promise<string>
  write(id: number, text: string): Promise<void>
  openExternal(url: string): void
}) {
  const open = new Map<number, Promise<Open>>()

  const kept = async (id: number): Promise<Kept> => {
    try {
      return JSON.parse((await deps.read(id)) || '{}') as Kept
    } catch {
      return {}
    }
  }
  const keep = async (id: number, patch: Partial<Kept>) =>
    deps.write(id, JSON.stringify({ ...(await kept(id)), ...patch }))

  /** What a server asks for when one signs in. Without `go` nothing is opened, it only uses what is there. */
  function pass(id: number, go?: (url: URL) => void, state = ''): OAuthClientProvider {
    let verifier = ''
    let found: OAuthDiscoveryState | undefined
    const home = `http://localhost:${HOME.port}${HOME.path}`
    return {
      redirectUrl: home,
      clientMetadata: {
        client_name: 'Keni Mail',
        client_uri: 'https://keni.app',
        redirect_uris: [home],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        token_endpoint_auth_method: 'none',
      },
      state: () => state,
      clientInformation: async () => (await kept(id)).client,
      saveClientInformation: (client) => keep(id, { client }),
      tokens: async () => (await kept(id)).tokens,
      saveTokens: (tokens) => keep(id, { tokens }),
      redirectToAuthorization: (url) => go?.(url),
      saveCodeVerifier: (text) => void (verifier = text),
      codeVerifier: () => verifier,
      saveDiscoveryState: (state) => void (found = state),
      discoveryState: () => found,
    }
  }

  async function connect(server: AiServer, signIn = false): Promise<Open> {
    const { Client, StreamableHTTPClientTransport, UnauthorizedError } =
      await import('@modelcontextprotocol/client')
    const fresh = () => new Client({ name: 'Keni Mail', version: '1.0.0' })
    const web = webOf(server.at)
    let client = fresh()
    if (web) {
      const { key, tokens } = await kept(server.id)
      const wire = (provider?: OAuthClientProvider) =>
        new StreamableHTTPClientTransport(web, {
          ...(provider && { authProvider: provider }),
          ...(key && { requestInit: { headers: { authorization: `Bearer ${key}` } } }),
        })
      if (signIn) {
        const state = randomBytes(16).toString('base64url')
        const { back, close } = await comesBack(state)
        try {
          const go = wire(pass(server.id, (url) => deps.openExternal(url.href), state))
          await client.connect(go, { timeout: WAIT }).catch(async (error: unknown) => {
            if (!(error instanceof UnauthorizedError)) throw error
            await go.finishAuth(await back)
            client = fresh()
            await client.connect(wire(pass(server.id)), { timeout: WAIT })
          })
        } finally {
          close()
        }
      } else await client.connect(wire(tokens ? pass(server.id) : undefined), { timeout: WAIT })
    } else {
      const { StdioClientTransport } = await import('@modelcontextprotocol/client/stdio')
      const [command = '', ...args] = wordsOf(server.at)
      if (!command) throw new Error('This server has no address.')
      // Windows starts npx and its friends only through its shell.
      const shell = process.platform === 'win32' && !/\.exe$/i.test(command)
      const wire = new StdioClientTransport({
        command: shell ? 'cmd.exe' : command,
        args: shell ? ['/d', '/s', '/c', command, ...args] : args,
        stderr: 'ignore',
      })
      await client.connect(wire, { timeout: CALL })
    }
    const { tools } = await client.listTools(undefined, { timeout: WAIT })
    return {
      at: server.at,
      client,
      tools: tools.map((one): Tool => {
        const name = named(server.name, one.name)
        return {
          server: server.name,
          title: plain(one.title ?? one.annotations?.title ?? one.name).slice(0, 80),
          reads: one.annotations?.readOnlyHint === true,
          info: {
            type: 'function',
            function: {
              name,
              description: `${server.name}: ${plain(one.description ?? '').slice(0, ABOUT)}`,
              parameters: one.inputSchema,
            },
          },
          async run(input, signal) {
            const result = await client.callTool(
              { name: one.name, arguments: (input ?? {}) as Record<string, unknown> },
              { signal, timeout: CALL },
            )
            const content = (result.content ?? []) as { type: string; text?: string }[]
            const text = content
              .map((part) => (part.type === 'text' ? (part.text ?? '') : `(${part.type})`))
              .join('\n')
            return {
              text: text || JSON.stringify(result.structuredContent ?? {}),
              bad: result.isError === true,
            }
          },
        }
      }),
    }
  }

  /** It stays open from then on. One that didn't work is tried again the next time. */
  function reach(server: AiServer, signIn = false) {
    const there = open.get(server.id)
    if (there && !signIn) return there
    const job = connect(server, signIn)
    open.set(server.id, job)
    job.then(
      ({ client }) => {
        client.onclose = () => {
          if (open.get(server.id) === job) open.delete(server.id)
        }
      },
      () => {
        if (open.get(server.id) === job) open.delete(server.id)
      },
    )
    return job
  }

  function shut(id: number) {
    const job = open.get(id)
    open.delete(id)
    void job?.then(({ client }) => client.close()).catch(() => {})
  }

  const need = (id: number) => {
    const found = deps.list().find((one) => one.id === id)
    if (!found) throw new Error('This server is gone.')
    return found
  }

  const whyNot = (error: unknown): ServerState => {
    const text = error instanceof Error ? error.message : String(error)
    const { status, name } = (error ?? {}) as { status?: number; name?: string }
    if (status === 401 || name === 'UnauthorizedError' || /\b401\b|unauthori[sz]ed/i.test(text))
      return { state: 'signin', tools: 0, why: '' }
    if (/ENOENT|not recognized|fetch failed|ECONN|timed? ?out/i.test(text))
      return { state: 'failed', tools: 0, why: 'It can’t be reached.' }
    return { state: 'failed', tools: 0, why: text.slice(0, 160) }
  }
  const good = ({ tools }: Open): ServerState => ({ state: 'ready', tools: tools.length, why: '' })

  return {
    /** Everything the AI may use there right now. A server that doesn't answer is left out. */
    async tools() {
      const all = deps.list()
      for (const id of open.keys()) if (!all.some((one) => one.id === id && one.on)) shut(id)
      const some = await Promise.all(
        all
          .filter((one) => one.on)
          .map((one) =>
            reach(one).then(
              ({ tools }) => tools,
              () => [] as Tool[],
            ),
          ),
      )
      return some.flat().slice(0, MOST)
    },
    check: (id: number): Promise<ServerState> => reach(need(id)).then(good, whyNot),
    async signIn(id: number): Promise<ServerState> {
      const server = need(id)
      if (!webOf(server.at)) throw new Error('This server has no sign-in.')
      shut(id)
      return good(await reach(server, true))
    },
    async key(id: number, key: string): Promise<ServerState> {
      const server = need(id)
      shut(id)
      await deps.write(id, key.trim() ? JSON.stringify({ key: key.trim() }) : '')
      return reach(server).then(good, whyNot)
    },
    /** Nothing of a server that was taken out stays here. */
    async forget(ids: number[]) {
      for (const id of ids) {
        shut(id)
        await deps.write(id, '')
      }
    },
    close() {
      for (const id of open.keys()) shut(id)
    },
  }
}

export type Servers = ReturnType<typeof createServers>
