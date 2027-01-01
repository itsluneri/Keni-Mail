import type {
  Cloud,
  EngineEvent,
  EngineMethod,
  NewAccount,
  Request,
  Response,
} from '../shared/types.ts'
import { FREE, type Shop } from '../shared/shop.ts'
import type { CloudPlace } from './addresses.ts'
import type { Bases } from './apps.ts'
import { createEngine } from './engine.ts'

type Port = {
  on(event: 'message', listener: (event: { data: unknown; ports: Port[] }) => void): void
  postMessage(message: unknown): void
  start?(): void
}

const parent = (process as unknown as { parentPort: Port }).parentPort
const pages = new Set<Port>()
const asked = new Map<number, { resolve(value: string): void; reject(error: Error): void }>()
let nextAsk = 1

function ask(kind: string, value: string) {
  return new Promise<string>((resolve, reject) => {
    const id = nextAsk++
    asked.set(id, { resolve, reject })
    parent.postMessage({ ask: kind, id, value })
  })
}

function emit(event: EngineEvent) {
  if (['notify', 'badge', 'asks', 'signins'].includes(event.type)) parent.postMessage({ event })
  const message: Response = { event }
  for (const page of pages) page.postMessage(message)
}

async function demoLogo(site: string) {
  const known = JSON.parse(process.env.KENI_LOGOS ?? '{}') as Record<string, string>
  return known[site] ?? ''
}

const ready = createEngine({
  calm: 600,
  dir: process.env.KENI_DATA ?? '',
  encrypt: (text) => ask('encrypt', text),
  decrypt: (text) => ask('decrypt', text),
  openExternal: (url) => void ask('openExternal', url).catch(() => {}),
  openPath: async (path) => void (await ask('openPath', path)),
  emit,
  ai: {
    app: process.env.KENI_APP ?? '',
    desktop: process.env.KENI_AI_DESKTOP ?? '',
    downloads: process.env.KENI_DOWNLOADS ?? '',
    ...(process.env.KENI_AI_BASES ? { bases: JSON.parse(process.env.KENI_AI_BASES) as Bases } : {}),
  },
  // From the code nothing is locked. An app somebody has installed has neither of these, so it always uses the
  // real shop.
  ...(process.env.KENI_SHOP
    ? { shop: JSON.parse(process.env.KENI_SHOP) as Shop }
    : process.env.KENI_FROM_CODE
      ? { shop: FREE }
      : {}),
  ...(process.env.KENI_DEMO && process.env.KENI_OLLAMA
    ? { ollama: { base: process.env.KENI_OLLAMA } }
    : {}),
  ...(process.env.KENI_DEMO && process.env.KENI_CLOUDS
    ? { clouds: JSON.parse(process.env.KENI_CLOUDS) as Record<Cloud, string> }
    : {}),
  ...(process.env.KENI_DEMO && process.env.KENI_CLOUDFLARE
    ? { cloudflare: JSON.parse(process.env.KENI_CLOUDFLARE) as CloudPlace }
    : {}),
  ...(process.env.KENI_LOGOS ? { findLogo: demoLogo, leave: async () => true } : {}),
})

if (process.env.KENI_DEMO)
  void ready.then(async ({ api }) => {
    if (api.accounts().length) return
    for (const input of JSON.parse(process.env.KENI_DEMO ?? '[]') as NewAccount[])
      await api.addAccount(input)
  })

async function answer(port: Port, request: Request) {
  try {
    const { api } = await ready
    const method = api[request.method as EngineMethod] as
      ((...args: unknown[]) => unknown) | undefined
    if (!method || !Object.hasOwn(api, request.method)) throw new Error('Unknown request')
    const result = await method(...request.args)
    port.postMessage({ id: request.id, ok: true, result } satisfies Response)
  } catch (error) {
    port.postMessage({
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    } satisfies Response)
  }
}

parent.on('message', ({ data, ports }) => {
  const message = data as {
    page?: true
    close?: true
    sync?: 'now' | 'again'
    id?: number
    value?: string
    error?: string
  }
  if (message.page && ports[0]) {
    const port = ports[0]
    pages.add(port)
    port.on('message', (event) => void answer(port, event.data as Request))
    ;(port as unknown as { on(event: 'close', run: () => void): void }).on('close', () => {
      pages.delete(port)
      if (!pages.size) void ready.then(({ api }) => api.editing(''))
    })
    port.start?.()
  } else if (message.sync) {
    void ready
      .then(({ api }) => {
        // After sleep the old connections are dead, even if they don’t know it yet.
        if (message.sync === 'again') for (const { id } of api.accounts()) void api.reconnect(id)
        else void api.sync(0)
      })
      .catch(() => {})
  } else if (message.close) {
    void ready
      .then((engine) => engine.close())
      .catch(() => {})
      .finally(() => process.kill(process.pid, 'SIGKILL'))
  } else if (message.id !== undefined) {
    const waiting = asked.get(message.id)
    asked.delete(message.id)
    if (message.error !== undefined) waiting?.reject(new Error(message.error))
    else waiting?.resolve(message.value ?? '')
  }
})
