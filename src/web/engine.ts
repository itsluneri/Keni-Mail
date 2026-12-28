import type { Bridge } from '../main/preload.ts'
import type { EngineApi, EngineEvent, EngineMethod, Response } from '../shared/types.ts'

declare global {
  interface Window {
    keni: Bridge
  }
}

type Remote = {
  [K in EngineMethod]: (
    ...args: Parameters<EngineApi[K]>
  ) => Promise<Awaited<ReturnType<EngineApi[K]>>>
}

export const bridge = window.keni

/** Set when this window only shows one mail. */
const only = /^#mail=(\d+):(.+)$/.exec(location.hash)
export const alone = only
  ? { accountId: Number(only[1]), threadId: decodeURIComponent(only[2] ?? '') }
  : null

const waiting = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>()
const listeners = new Set<(event: EngineEvent) => void>()
let next = 1
let open: (port: MessagePort) => void
const port = new Promise<MessagePort>((resolve) => (open = resolve))

window.addEventListener('message', (event) => {
  if (event.source !== window || event.data !== 'engine-port' || !event.ports[0]) return
  const [found] = event.ports
  found.onmessage = ({ data }: MessageEvent<Response>) => {
    if ('event' in data) return listeners.forEach((run) => run(data.event))
    const call = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.ok) call?.resolve(data.result)
    else call?.reject(new Error(data.error))
  }
  open(found)
})

export const engine = new Proxy({} as Remote, {
  get:
    (_target, method: string) =>
    async (...args: unknown[]) => {
      const to = await port
      return new Promise((resolve, reject) => {
        const id = next++
        waiting.set(id, { resolve, reject })
        to.postMessage({ id, method, args })
      })
    },
})

export function onEngine(listener: (event: EngineEvent) => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

bridge.ready()

if (import.meta.hot) import.meta.hot.accept(() => location.reload())
