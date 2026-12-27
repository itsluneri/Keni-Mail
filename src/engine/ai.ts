import { chmod, mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { createServer, type Server, type Socket } from 'node:net'
import { dirname, join } from 'node:path'
import { CLIENT_INFO_META_KEY, McpServer, type ServerContext } from '@modelcontextprotocol/server'
import { StdioServerTransport, serveStdio } from '@modelcontextprotocol/server/stdio'
import type { AiInfo, EngineApi, EngineEvent } from '../shared/types.ts'
import type { Store } from './db.ts'
import { createGate, plain, Refused, type Caller } from './gate.ts'
import { GUIDE, addTools, type Kit } from './tools.ts'

export type AiPlace = { app: string; desktop: string; downloads: string }

const SOME = 'An AI app'
const UNDOS = 50
const PLUGS = 24
const KNOWN: [RegExp, string][] = [
  [/^cursor/i, 'Cursor'],
  [/^visual studio code|^vs ?code/i, 'VS Code'],
  [/^codex/i, 'Codex'],
  [/^chatgpt|^openai/i, 'ChatGPT'],
]

const spelled = (name: string) =>
  /^[a-z\d]+(?:[-_][a-z\d]+)+$/.test(name)
    ? name
        .split(/[-_]/)
        .filter((word, at) => !at || word !== 'ai')
        .map((word) => word[0]?.toUpperCase() + word.slice(1))
        .join(' ')
    : name

export function appName(given: string | undefined) {
  const clean = (given ?? '')
    .slice(0, 200)
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
  return KNOWN.find(([test]) => test.test(clean))?.[1] ?? (spelled(clean).slice(0, 32) || SOME)
}

const quote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`

export const script = (app: string) => `#!/bin/sh
here="$(cd "$(dirname "$0")" && pwd)"
app=${quote(app)}
if [ ! -f "$here/on" ]; then
  echo "AI access is off. Turn it on in Mono Mail under Settings, AI access." >&2
  exit 1
fi
up() { nc -U "$here/mono-mail.sock" </dev/null >/dev/null 2>&1; }
if ! up; then
  if [ -d "$app" ] && [ "$(uname)" = Darwin ] && ! pgrep -qf "^$app/Contents/MacOS/"; then
    open -g -a "$app" --args --background
  fi
  n=0
  until up; do
    n=$((n + 1))
    if [ "$n" -gt 80 ]; then
      echo "Mono Mail is not open." >&2
      exit 1
    fi
    sleep 0.25
  done
fi
exec nc -U "$here/mono-mail.sock"
`

export async function joinDesktop(path: string, command: string, on: boolean) {
  const at = await realpath(path).catch(() => path)
  const text = await readFile(at, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return ''
    throw error
  })
  let config: Record<string, unknown>
  try {
    config = text.trim() ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    throw new Error(
      'The settings file of that app has a mistake in it, so Mono Mail left it alone.',
    )
  }
  const servers = config.mcpServers ?? {}
  if (!isObject(config) || !isObject(servers))
    throw new Error('The settings file of that app looks unusual, so Mono Mail left it alone.')
  const { 'mono-mail': _old, ...rest } = servers
  config.mcpServers = on ? { ...rest, 'mono-mail': { command, args: [] } } : rest
  const mode = (await stat(at).catch(() => null))?.mode ?? 0o600
  const fresh = `${at}.mono-mail`
  await writeFile(fresh, `${JSON.stringify(config, null, 2)}\n`, { mode: mode & 0o777 })
  await rename(fresh, at)
}

const isObject = (it: unknown): it is Record<string, unknown> =>
  typeof it === 'object' && it !== null && !Array.isArray(it)

export function createAi({
  dir,
  place,
  store,
  allowed,
  api,
  emit,
  wait,
  whole,
  file,
}: {
  dir: string
  place: AiPlace
  store: Store
  allowed(): boolean
  api: EngineApi
  emit(event: EngineEvent): void
  wait?: number | undefined
} & Pick<Kit, 'whole' | 'file'>) {
  const home = join(dir, 'ai')
  const pipe = join(home, 'mono-mail.sock')
  const command = join(home, 'mono-mail-mcp')
  const able = process.platform !== 'win32'
  const gate = createGate({
    settings: () => store.settings(),
    emit,
    ...(wait === undefined ? {} : { wait }),
  })
  const plugs = new Map<Socket, { caller: Caller; refresh: Set<() => void>; close(): void }>()
  const undos = new Map<number, { caller: number; text: string; run(): void }>()
  let door: Server | null = null
  let turn = Promise.resolve()
  let next = 1
  let writing = ''
  let problem = ''

  const kit: Kit = {
    store,
    api,
    gate,
    downloads: place.downloads,
    whole,
    file,
    busy: (id) => !!id && id === writing,
    did(caller, text, { undo, draftId = '', wait: hold = 0 } = {}) {
      const key = undo ? next++ : 0
      if (undo) {
        undos.set(key, { caller: caller.id, text, run: undo })
        const oldest = undos.keys().next().value
        if (undos.size > UNDOS && oldest !== undefined) undos.delete(oldest)
      }
      emit({ type: 'did', text: `${caller.name}: ${plain(text)}`, undo: key, draftId, wait: hold })
    },
    undoLast(caller) {
      const last = [...undos].findLast(([, one]) => one.caller === caller.id)
      if (!last) throw new Refused('There is nothing left to undo.')
      undos.delete(last[0])
      last[1].run()
      return last[1].text
    },
  }

  function plug(socket: Socket) {
    if (plugs.size >= PLUGS) return socket.destroy()
    const caller: Caller = { id: next++, name: SOME }
    const refresh = new Set<() => void>()
    const servers = new Set<McpServer>()
    const meet = (name: string | undefined) => {
      if (!name) return
      const clean = appName(name)
      if (clean === caller.name) return
      caller.name = clean
      emit({ type: 'apps' })
    }
    const callerOf = (context: ServerContext): Caller => {
      const { envelope, signal } = context.mcpReq
      for (const one of servers) meet(one.server.getClientVersion()?.name)
      const said = (envelope as Record<string, { name?: string } | undefined> | undefined)?.[
        CLIENT_INFO_META_KEY
      ]
      meet(said?.name)
      return { ...caller, stop: signal }
    }
    const handle = serveStdio(
      () => {
        const server = new McpServer(
          { name: 'mono-mail', title: 'Mono Mail', version: '1.0.0' },
          { capabilities: { tools: { listChanged: true } }, instructions: GUIDE },
        )
        servers.add(server)
        server.server.oninitialized = () => meet(server.server.getClientVersion()?.name)
        refresh.add(addTools(server, kit, callerOf))
        return server
      },
      { transport: new StdioServerTransport(socket, socket), onerror: () => {} },
    )
    const close = () => {
      if (!plugs.delete(socket)) return
      gate.leave(caller)
      void handle.close().catch(() => {})
      socket.destroy()
      emit({ type: 'apps' })
    }
    plugs.set(socket, { caller, refresh, close })
    socket.on('error', close)
    socket.on('close', close)
  }

  async function open() {
    if (door) return
    await mkdir(home, { recursive: true, mode: 0o700 })
    await chmod(home, 0o700)
    await rm(pipe, { force: true })
    const server = createServer(plug)
    await new Promise<void>((done, failed) => {
      server.once('error', failed)
      server.listen(pipe, done)
    })
    door = server
    await chmod(pipe, 0o600)
    const text = script(place.app)
    if ((await readFile(command, 'utf8').catch(() => '')) !== text) {
      await writeFile(`${command}.new`, text, { mode: 0o700 })
      await chmod(`${command}.new`, 0o700)
      await rename(`${command}.new`, command)
    }
    await writeFile(join(home, 'on'), '')
  }

  async function shut(off: boolean) {
    for (const one of plugs.values()) one.close()
    const server = door
    door = null
    if (server) await new Promise<void>((done) => server.close(() => done()))
    if (off) await rm(join(home, 'on'), { force: true })
    await rm(pipe, { force: true })
  }

  function apply() {
    const on = able && allowed() && store.settings().ai
    gate.review()
    for (const one of plugs.values()) for (const run of one.refresh) run()
    turn = turn
      .then(() => (on ? open() : shut(true)))
      .then(
        () => void (problem = ''),
        (error: Error) => void (problem = error.message),
      )
    return turn
  }

  return {
    apply,
    asks: gate.list,
    answer: gate.answer,
    editing: (id: string) => void (writing = id),
    undo(key: number) {
      const one = undos.get(key)
      undos.delete(key)
      one?.run()
    },
    async info(): Promise<AiInfo> {
      await turn
      const text = place.desktop ? await readFile(place.desktop, 'utf8').catch(() => '') : ''
      const there = place.desktop && (await stat(dirname(place.desktop)).catch(() => null))
      let joined = false
      try {
        const servers = (JSON.parse(text) as { mcpServers?: Record<string, { command?: string }> })
          .mcpServers
        joined = servers?.['mono-mail']?.command === command
      } catch {}
      return {
        apps: [
          ...new Set(
            [...plugs.values()].map((one) => one.caller.name).filter((one) => one !== SOME),
          ),
        ],
        command: able ? command : '',
        desktop: !there ? 'missing' : joined ? 'yes' : 'no',
        problem,
      }
    },
    connectDesktop: (on: boolean) => joinDesktop(place.desktop, command, on),
    async close() {
      await turn
      await shut(false)
    },
  }
}
