// Comes before everything else in the bundle: what Node has and the phone doesn’t.
import { Buffer as Bytes } from './node/buffer.ts'
import { platform } from './platform.ts'

export { Bytes as Buffer }

export const process = {
  env: {} as Record<string, string | undefined>,
  platform: 'android',
  arch: 'arm64',
  version: 'v24.0.0',
  versions: { node: '24.0.0' },
  argv: [] as string[],
  pid: 1,
  cwd: () => '/',
  on: () => process,
  once: () => process,
  off: () => process,
  emitWarning: () => {},
  hrtime: Object.assign(
    () => {
      const now = Date.now()
      return [Math.floor(now / 1000), (now % 1000) * 1e6]
    },
    { bigint: () => BigInt(Date.now()) * 1_000_000n },
  ),
  nextTick: (run: (...args: unknown[]) => void, ...args: unknown[]) =>
    queueMicrotask(() => run(...args)),
}

type Decoder = {
  encodingExists(name: string): boolean
  decode(data: Uint8Array, name: string): string
}
let decoder: Decoder | undefined
/** It is built on what stands here, so it comes later. */
export const setDecoder = (given: Decoder) => {
  decoder = given
}

/** The one of the phone only knows UTF-8. Mail knows many more. */
export class TextDecoder {
  encoding: string
  #fatal: boolean
  constructor(encoding = 'utf-8', { fatal = false }: { fatal?: boolean } = {}) {
    this.encoding = encoding.toLowerCase()
    if (!decoder?.encodingExists(this.encoding)) throw new RangeError(`Unknown encoding ${encoding}`)
    this.#fatal = fatal
  }
  decode(data: Uint8Array | ArrayBuffer = new Uint8Array()) {
    const bytes =
      data instanceof ArrayBuffer
        ? Bytes.from(data)
        : Bytes.from(data.buffer, data.byteOffset, data.byteLength)
    const text = decoder!.decode(bytes, this.encoding)
    if (this.#fatal && text.includes('\ufffd')) throw new TypeError('Not valid')
    return text
  }
}

const root = globalThis as unknown as Record<string, unknown>

const add = (to: object, name: string, value: unknown) => {
  if (!(name in to)) Object.defineProperty(to, name, { value, writable: true, configurable: true })
}

/** What comes back can be read piece by piece in Node. Here it comes at once, and is never long. */
export const fetch = async (to: string | URL, how: RequestInit = {}) => {
  const { body } = how
  const form = body instanceof URLSearchParams
  const answer = await platform().fetch(String(to), {
    ...how,
    ...(form
      ? {
          body: body.toString(),
          headers: { 'content-type': 'application/x-www-form-urlencoded', ...(how.headers as object) },
        }
      : {}),
  })
  const { status, ok, headers, url } = answer
  return {
    status,
    ok,
    headers,
    url,
    text: () => answer.text(),
    json: () => answer.json(),
    arrayBuffer: () => answer.arrayBuffer(),
    body: {
      cancel: async () => {},
      async *[Symbol.asyncIterator]() {
        yield new Uint8Array(await answer.arrayBuffer())
      },
    },
  }
}
/** The same numbers as everywhere else in here. */
export const crypto = {
  getRandomValues<T extends Uint8Array>(into: T) {
    const bytes = new Uint8Array(into.buffer, into.byteOffset, into.byteLength)
    bytes.set(platform().random(bytes.length))
    return into
  },
  randomUUID() {
    const hex = Bytes.from(platform().random(16)).toString('hex')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`
  },
}

// The mail libraries look for it where a browser has it.
add(globalThis, 'crypto', crypto)

add(Promise, 'withResolvers', function withResolvers<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
})
add(Array.prototype, 'toSorted', function toSorted<T>(this: T[], by?: (a: T, b: T) => number) {
  return [...this].sort(by)
})
add(Map, 'groupBy', function groupBy<T, K>(items: Iterable<T>, by: (item: T, n: number) => K) {
  const out = new Map<K, T[]>()
  let n = 0
  for (const one of items) {
    const key = by(one, n++)
    const list = out.get(key)
    if (list) list.push(one)
    else out.set(key, [one])
  }
  return out
})
add(Object, 'groupBy', function groupBy<T>(items: Iterable<T>, by: (item: T, n: number) => string) {
  const out: Record<string, T[]> = Object.create(null)
  let n = 0
  for (const one of items) (out[by(one, n++)] ??= []).push(one)
  return out
})
add(URL, 'parse', (text: string, base?: string) => {
  try {
    return new URL(text, base)
  } catch {
    return null
  }
})
if (typeof AbortSignal !== 'undefined')
  add(AbortSignal, 'timeout', (ms: number) => {
    const stop = new AbortController()
    setTimeout(
      () => stop.abort(Object.assign(new Error('It took too long.'), { name: 'TimeoutError' })),
      ms,
    )
    return stop.signal
  })
add(root, 'setImmediate', (run: () => void) => setTimeout(run, 0))
add(root, 'clearImmediate', (id: number) => clearTimeout(id))

// Timers are numbers here. In Node they can be told not to keep the app open.
const real = { timeout: root.setTimeout, interval: root.setInterval } as {
  timeout: typeof globalThis.setTimeout
  interval: typeof globalThis.setInterval
}
class Timer {
  id: unknown
  constructor(id: unknown) {
    this.id = id
  }
  ref() {
    return this
  }
  unref() {
    return this
  }
  hasRef() {
    return true
  }
  refresh() {
    return this
  }
}
const idOf = (timer: unknown) => (timer instanceof Timer ? timer.id : timer) as never
/** A phone can only wait for so long at once. */
const LONGEST = 2 ** 31 - 1
export const setTimeout = (run: (...args: never[]) => void, ms = 0, ...args: never[]) =>
  new Timer(real.timeout(run, Math.min(ms, LONGEST), ...args)) as never
export const setInterval = (run: (...args: never[]) => void, ms = 0, ...args: never[]) =>
  new Timer(real.interval(run, Math.min(ms, LONGEST), ...args)) as never
export const clearTimeout = (timer: unknown) => globalThis.clearTimeout(idOf(timer))
export const clearInterval = (timer: unknown) => globalThis.clearInterval(idOf(timer))
