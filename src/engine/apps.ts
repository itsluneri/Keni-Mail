import { chmod, readFile, readdir, realpath, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

/** Where other apps on this computer keep their settings. */
export type Bases = { home: string; roaming: string; local: string }
export type Run = { command: string; args: string[] }

const NAME = 'keni-mail'

type How = 'mcpServers' | 'servers' | 'toml'
type App = { id: string; name: string; how: How; files(bases: Bases): Promise<string[]> | string[] }

/** Claude from the Microsoft Store way of installing reads its settings in a folder of its own, not where they
    usually are. Both are kept the same, because one can't see from here which of them it reads. */
async function claudes({ roaming, local }: Bases) {
  const own = await readdir(join(local, 'Packages')).catch(() => [] as string[])
  return [
    join(roaming, 'Claude'),
    ...own
      .filter((one) => one.startsWith('Claude_'))
      .map((one) => join(local, 'Packages', one, 'LocalCache', 'Roaming', 'Claude')),
  ].map((dir) => join(dir, 'claude_desktop_config.json'))
}

const APPS: App[] = [
  { id: 'claude', name: 'Claude', how: 'mcpServers', files: claudes },
  {
    id: 'codex',
    name: 'Codex',
    how: 'toml',
    files: ({ home }) => [join(home, '.codex', 'config.toml')],
  },
  {
    id: 'cursor',
    name: 'Cursor',
    how: 'mcpServers',
    files: ({ home }) => [join(home, '.cursor', 'mcp.json')],
  },
  {
    id: 'vscode',
    name: 'VS Code',
    how: 'servers',
    files: ({ roaming }) => [join(roaming, 'Code', 'User', 'mcp.json')],
  },
  {
    id: 'gemini',
    name: 'Gemini',
    how: 'mcpServers',
    files: ({ home }) => [join(home, '.gemini', 'settings.json')],
  },
]

/** Windows refuses to change a file while another app reads it. That is over in a moment. */
export async function patiently<T>(run: () => Promise<T>): Promise<T> {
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

const isObject = (it: unknown): it is Record<string, unknown> =>
  typeof it === 'object' && it !== null && !Array.isArray(it)

const textOf = (path: string) =>
  readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return ''
    throw error
  })

async function put(path: string, text: string) {
  const mode = (await stat(path).catch(() => null))?.mode ?? 0o600
  const fresh = `${path}.keni-mail`
  await writeFile(fresh, text, { mode: mode & 0o777 })
  await chmod(fresh, mode & 0o777).catch(() => {})
  await patiently(() => rename(fresh, path))
}

/** Writes Keni Mail into the settings of an app, or takes it out. Everything else in there stays as it is. */
export async function joinJson(
  path: string,
  { command, args }: Run,
  on: boolean,
  key: 'mcpServers' | 'servers' = 'mcpServers',
) {
  const at = await realpath(path).catch(() => path)
  const text = await textOf(at)
  let config: Record<string, unknown>
  try {
    config = text.trim() ? (JSON.parse(text) as Record<string, unknown>) : {}
  } catch {
    throw new Error(
      'The settings file of that app has a mistake in it, so Keni Mail left it alone.',
    )
  }
  const servers = config[key] ?? {}
  if (!isObject(config) || !isObject(servers))
    throw new Error('The settings file of that app looks unusual, so Keni Mail left it alone.')
  const { [NAME]: _old, ...rest } = servers
  const mine = key === 'servers' ? { type: 'stdio', command, args } : { command, args }
  config[key] = on ? { ...rest, [NAME]: mine } : rest
  await put(at, `${JSON.stringify(config, null, 2)}\n`)
}

const HEAD = `[mcp_servers.${NAME}]`

/** Everything from its own headline to the next one. */
function without(text: string) {
  const lines = text.split('\n')
  const start = lines.findIndex((line) => line.trim() === HEAD)
  if (start < 0) return text
  const more = lines.slice(start + 1).findIndex((line) => /^\s*\[/.test(line))
  const end = more < 0 ? lines.length : start + 1 + more
  return [...lines.slice(0, start), ...lines.slice(end)].join('\n')
}

export async function joinToml(path: string, { command, args }: Run, on: boolean) {
  const at = await realpath(path).catch(() => path)
  const rest = without((await textOf(at)).replaceAll('\r\n', '\n')).trimEnd()
  const mine = `${HEAD}\ncommand = ${JSON.stringify(command)}\nargs = ${JSON.stringify(args)}`
  await put(at, `${[rest, on && mine].filter(Boolean).join('\n\n')}\n`)
}

/** Whether what stands there is this very copy of Keni Mail, and not an older one somewhere else. */
async function joined(path: string, how: How, { command, args }: Run) {
  const text = await textOf(path).catch(() => '')
  if (how === 'toml')
    return text.includes(HEAD) && args.every((one) => text.includes(JSON.stringify(one)))
  try {
    const it = (JSON.parse(text) as Record<string, Record<string, Run> | undefined>)[how]?.[NAME]
    return it?.command === command && it.args.join('\n') === args.join('\n')
  } catch {
    return false
  }
}

export function createApps(bases: Bases, run: Run) {
  /** Only where the app has been before: nobody wants folders of apps they don't have. */
  const there = async (app: App) => {
    const files = await app.files(bases)
    const all = await Promise.all(
      files.map(async (one) => ((await stat(dirname(one)).catch(() => null)) ? [one] : [])),
    )
    return all.flat()
  }
  return {
    list: () =>
      Promise.all(
        APPS.map(async (app) => {
          const files = await there(app)
          const in_ = await Promise.all(files.map((one) => joined(one, app.how, run)))
          const state = !files.length ? 'missing' : in_.every(Boolean) ? 'yes' : 'no'
          return { id: app.id, name: app.name, state: state as 'missing' | 'no' | 'yes' }
        }),
      ),
    async connect(id: string, on: boolean) {
      const app = APPS.find((one) => one.id === id)
      const files = app ? await there(app) : []
      if (!app || !files.length) throw new Error('This app isn’t on this computer.')
      for (const file of files)
        if (app.how === 'toml') await joinToml(file, run, on)
        else await joinJson(file, run, on, app.how)
    },
  }
}
