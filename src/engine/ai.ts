import { chmod, mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { createServer, type Server, type Socket } from 'node:net'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { CLIENT_INFO_META_KEY, McpServer, type ServerContext } from '@modelcontextprotocol/server'
import { StdioServerTransport, serveStdio } from '@modelcontextprotocol/server/stdio'
import type { AiInfo, EngineApi, EngineEvent } from '../shared/types.ts'
import type { Store } from './db.ts'
import { createDoor, type Guest } from './door.ts'
import { createGate, plain, Refused, type Caller } from './gate.ts'
import { GUIDE, addTools, type Kit } from './tools.ts'

export type AiPlace = { app: string; desktop: string; downloads: string }

const SOME = 'An AI app'
const UNDOS = 50
const PLUGS = 24
/** How long a connection may stay without a single word. */
const SILENT = 60_000
const KNOWN: [RegExp, string][] = [
  [/^cursor(-vscode)?$/i, 'Cursor'],
  [/^(visual studio code|vs ?code)( - insiders)?$/i, 'VS Code'],
  [/^codex(-mcp-client)?$/i, 'Codex'],
  [/^(chatgpt|openai(-mcp)?)$/i, 'ChatGPT'],
]

/** Windows refuses to change a file while another app reads it. That is over in a moment. */
async function patiently<T>(run: () => Promise<T>): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await run()
    } catch (error) {
      const { code = '' } = error as NodeJS.ErrnoException
      if (process.platform !== 'win32' || n > 60 || !/^(EBUSY|EPERM|EACCES)$/.test(code))
        throw error
      await sleep(50)
    }
  }
}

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
  echo "AI access is off. Turn it on in Keni Mail under Settings, AI." >&2
  exit 1
fi
up() { nc -U "$here/keni-mail.sock" </dev/null >/dev/null 2>&1; }
if ! up; then
  if [ -d "$app" ] && [ "$(uname)" = Darwin ] && ! pgrep -qf "^$app/Contents/MacOS/"; then
    open -g -a "$app" --args --background
  fi
  n=0
  until up; do
    n=$((n + 1))
    if [ "$n" -gt 80 ]; then
      echo "Keni Mail is not open." >&2
      exit 1
    fi
    sleep 0.25
  done
fi
exec nc -U "$here/keni-mail.sock"
`

/** The same for Windows, which has pipes with names instead of socket files. */
// The mark at the start tells Windows PowerShell that the text is UTF-8.
const bridge = (app: string) => `\ufeff$ErrorActionPreference = 'Stop'
$app = '${app.replaceAll("'", "''")}'
$note = Join-Path $PSScriptRoot 'on'
function Stop-With($text) { [Console]::Error.WriteLine($text); exit 1 }
$pipe = $null
for ($n = 0; $n -lt 80; $n++) {
  if (-not (Test-Path -LiteralPath $note)) {
    Stop-With 'AI access is off. Turn it on in Keni Mail under Settings, AI.'
  }
  $name = ''
  try {
    $file = [IO.File]::Open($note, 'Open', 'Read', 'ReadWrite, Delete')
    try { $name = (New-Object IO.StreamReader($file)).ReadToEnd().Trim() } finally { $file.Dispose() }
  } catch {}
  if ($name) {
    $pipe = New-Object IO.Pipes.NamedPipeClientStream('.', $name, 'InOut', 'Asynchronous')
    try { $pipe.Connect(250); break } catch { $pipe.Dispose(); $pipe = $null }
  }
  if ($n -eq 2 -and $app) { Start-Process -FilePath $app -ArgumentList '--background' }
  Start-Sleep -Milliseconds 250
}
if (-not $pipe) { Stop-With 'Keni Mail is not open.' }
$in = [Console]::OpenStandardInput()
$out = [Console]::OpenStandardOutput()
$up = $in.CopyToAsync($pipe, 4096)
$buffer = New-Object byte[] 65536
try {
  while ($true) {
    $down = $pipe.ReadAsync($buffer, 0, $buffer.Length)
    if ([Threading.Tasks.Task]::WaitAny($up, $down) -eq 0) { break }
    $count = $down.Result
    if ($count -le 0) { break }
    $out.Write($buffer, 0, $count)
    $out.Flush()
  }
} catch {}
[Environment]::Exit(0)
`

export type Run = { command: string; args: string[] }

export async function joinDesktop(path: string, { command, args }: Run, on: boolean) {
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
      'The settings file of that app has a mistake in it, so Keni Mail left it alone.',
    )
  }
  const servers = config.mcpServers ?? {}
  if (!isObject(config) || !isObject(servers))
    throw new Error('The settings file of that app looks unusual, so Keni Mail left it alone.')
  const { 'keni-mail': _old, ...rest } = servers
  config.mcpServers = on ? { ...rest, 'keni-mail': { command, args } } : rest
  const mode = (await stat(at).catch(() => null))?.mode ?? 0o600
  const fresh = `${at}.keni-mail`
  await writeFile(fresh, `${JSON.stringify(config, null, 2)}\n`, { mode: mode & 0o777 })
  await patiently(() => rename(fresh, at))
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
  const windows = process.platform === 'win32'
  const pipe = join(home, 'keni-mail.sock')
  const launcher = join(home, windows ? 'keni-mail-mcp.ps1' : 'keni-mail-mcp')
  const run: Run = windows
    ? {
        command: 'powershell.exe',
        args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', launcher],
      }
    : { command: launcher, args: [] }
  const gate = createGate({
    settings: () => store.settings(),
    emit,
    ...(wait === undefined ? {} : { wait }),
  })
  const entrance = createDoor({
    settings: () => store.settings(),
    save: (patch) => void api.setSettings(patch),
    emit,
    unnamed: SOME,
    ...(wait === undefined ? {} : { wait }),
  })
  const plugs = new Map<Socket, { caller: Guest; refresh: Set<() => void>; close(): void }>()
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

  const guests = () => [...plugs.values()].map((one) => one.caller)

  function plug(socket: Socket) {
    if (plugs.size >= PLUGS) return socket.destroy()
    const caller: Guest = { id: next++, name: SOME }
    const refresh = new Set<() => void>()
    const servers = new Set<McpServer>()
    const meet = (name: string | undefined) => {
      if (!name) return
      const clean = appName(name)
      if (clean === caller.name) return
      entrance.leave(caller)
      caller.name = clean
      emit({ type: 'apps' })
      entrance.knock(caller)
    }
    const callerOf = (context: ServerContext): Caller => {
      const { envelope, signal } = context.mcpReq
      for (const one of servers) meet(one.server.getClientVersion()?.name)
      const said = (envelope as Record<string, { name?: string } | undefined> | undefined)?.[
        CLIENT_INFO_META_KEY
      ]
      meet(said?.name)
      return { id: caller.id, name: caller.name, stop: signal }
    }
    // It gives up by itself on a line without an end. The app has to hear about that.
    const wire = new StdioServerTransport(socket, socket)
    const hangUp = wire.close.bind(wire)
    wire.close = async () => {
      await hangUp()
      close()
    }
    const handle = serveStdio(
      () => {
        const server = new McpServer(
          { name: 'keni-mail', title: 'Keni Mail', version: '1.0.0' },
          { capabilities: { tools: { listChanged: true } }, instructions: GUIDE },
        )
        servers.add(server)
        server.server.oninitialized = () => meet(server.server.getClientVersion()?.name)
        refresh.add(
          addTools(server, kit, callerOf, {
            enter: () => entrance.enter(caller),
            sees: (accountId) => entrance.sees(caller, accountId),
          }),
        )
        return server
      },
      { transport: wire, onerror: () => {} },
    )
    const hello = setTimeout(() => close(), SILENT)
    hello.unref()
    const close = () => {
      if (!plugs.delete(socket)) return
      clearTimeout(hello)
      gate.leave(caller)
      entrance.leave(caller)
      void handle.close().catch(() => {})
      socket.destroy()
      emit({ type: 'apps' })
    }
    plugs.set(socket, { caller, refresh, close })
    socket.once('data', () => clearTimeout(hello))
    socket.on('error', close)
    socket.on('close', close)
  }

  async function open() {
    if (door) return
    await mkdir(home, { recursive: true, mode: 0o700 })
    await chmod(home, 0o700)
    if (!windows) await rm(pipe, { force: true })
    const name = windows ? `keni-mail-${randomBytes(16).toString('hex')}` : ''
    const server = createServer(plug)
    await new Promise<void>((done, failed) => {
      server.once('error', failed)
      server.listen(windows ? `\\\\.\\pipe\\${name}` : pipe, done)
    })
    door = server
    if (!windows) await chmod(pipe, 0o600)
    const text = (windows ? bridge : script)(place.app)
    if ((await readFile(launcher, 'utf8').catch(() => '')) !== text) {
      await writeFile(`${launcher}.new`, text, { mode: 0o700 })
      await chmod(`${launcher}.new`, 0o700)
      await patiently(() => rename(`${launcher}.new`, launcher))
    }
    await patiently(() => writeFile(join(home, 'on'), name, { mode: 0o600 }))
  }

  async function shut(off: boolean) {
    for (const one of plugs.values()) one.close()
    const server = door
    door = null
    if (server) await new Promise<void>((done) => server.close(() => done()))
    if (off) await patiently(() => rm(join(home, 'on'), { force: true }))
    await rm(pipe, { force: true })
  }

  function apply() {
    const on = allowed() && store.settings().ai
    gate.review()
    entrance.review()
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
    kit,
    apply,
    asks: gate.list,
    answer: gate.answer,
    signIns: entrance.list,
    answerSignIn: entrance.answer,
    askSignIn: (app: string) => entrance.invite(app, guests()),
    joined: (accountId: number) => entrance.joined(accountId, guests()),
    signOut(app: string) {
      entrance.signOut(app, guests())
      for (const guest of guests()) if (guest.name === app) gate.leave(guest)
      emit({ type: 'apps' })
    },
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
        const servers = (JSON.parse(text) as { mcpServers?: Record<string, Run> }).mcpServers
        const { command, args } = servers?.['keni-mail'] ?? {}
        joined = command === run.command && (args?.at(-1) ?? '') === (run.args.at(-1) ?? '')
      } catch {}
      return {
        apps: [
          ...new Set(
            [...plugs.values()].map((one) => one.caller.name).filter((one) => one !== SOME),
          ),
        ],
        ...run,
        desktop: !there ? 'missing' : joined ? 'yes' : 'no',
        problem,
      }
    },
    connectDesktop: (on: boolean) => joinDesktop(place.desktop, run, on),
    async close() {
      await turn
      await shut(false)
    },
  }
}
