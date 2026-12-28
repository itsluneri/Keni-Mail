import type { EngineEvent, EngineMethod, NewAccount, Request, Response } from '../shared/types.ts'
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
  if (['notify', 'badge', 'asks'].includes(event.type)) parent.postMessage({ event })
  const message: Response = { event }
  for (const page of pages) page.postMessage(message)
}

async function demoLogo(site: string) {
  const known = JSON.parse(process.env.MONOMAIL_LOGOS ?? '{}') as Record<string, string>
  return known[site] ?? ''
}

const ready = createEngine({
  dir: process.env.MONOMAIL_DATA ?? '',
  encrypt: (text) => ask('encrypt', text),
  decrypt: (text) => ask('decrypt', text),
  openExternal: (url) => void ask('openExternal', url).catch(() => {}),
  openPath: async (path) => void (await ask('openPath', path)),
  emit,
  ai: {
    app: process.env.MONOMAIL_APP ?? '',
    desktop: process.env.MONOMAIL_AI_DESKTOP ?? '',
    downloads: process.env.MONOMAIL_DOWNLOADS ?? '',
  },
  ...(process.env.MONOMAIL_DEMO && process.env.MONOMAIL_OLLAMA
    ? { ollama: { base: process.env.MONOMAIL_OLLAMA } }
    : {}),
  ...(process.env.MONOMAIL_LOGOS ? { findLogo: demoLogo, leave: async () => true } : {}),
})

if (process.env.MONOMAIL_DEMO)
  void ready.then(async ({ api }) => {
    if (api.accounts().length) return
    for (const input of JSON.parse(process.env.MONOMAIL_DEMO ?? '[]') as NewAccount[])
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
  const message = data as { page?: true; close?: true; id?: number; value?: string; error?: string }
  if (message.page && ports[0]) {
    const port = ports[0]
    pages.add(port)
    port.on('message', (event) => void answer(port, event.data as Request))
    ;(port as unknown as { on(event: 'close', run: () => void): void }).on('close', () => {
      pages.delete(port)
      if (!pages.size) void ready.then(({ api }) => api.editing(''))
    })
    port.start?.()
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
