import { platform } from '../platform.ts'

type Done<T> = (error: Error | null, found?: T, family?: number) => void

const none = (host: string) =>
  Object.assign(new Error(`Nothing found for ${host}`), { code: 'ENOTFOUND' })

/** Reads what a name server answered. Names in there can point back to where they stood before. */
function read(data: Uint8Array, wanted: number) {
  const two = (at: number) => ((data[at] ?? 0) << 8) | (data[at + 1] ?? 0)
  const name = (from: number): [text: string, next: number] => {
    const parts: string[] = []
    let at = from
    let next = 0
    for (let hops = 0; hops < 64; hops++) {
      const size = data[at] ?? 0
      if (!size) return [parts.join('.'), next || at + 1]
      if (size >= 192) {
        next ||= at + 2
        at = two(at) & 0x3fff
        continue
      }
      parts.push(String.fromCharCode(...data.subarray(at + 1, at + 1 + size)))
      at += size + 1
    }
    throw new Error('This answer never ends.')
  }
  const out: { at: number; size: number; name: (from: number) => string }[] = []
  let at = 12
  for (let n = two(4); n > 0; n--) at = name(at)[1] + 4
  for (let n = two(6); n > 0 && at < data.length; n--) {
    at = name(at)[1]
    const type = two(at)
    const size = two(at + 8)
    if (type === wanted) out.push({ at: at + 10, size, name: (from) => name(from)[0] })
    at += 10 + size
  }
  return { out, two, code: (data[3] ?? 0) & 15 }
}

async function ask(host: string, type: number) {
  const data = await platform().wire.records(host, type)
  const found = read(data, type)
  // No such name is something else than a name without this.
  if (found.code === 3) throw none(host)
  if (!found.out.length) throw Object.assign(new Error(`No record for ${host}`), { code: 'ENODATA' })
  return { ...found, data }
}

export const promises = {
  async resolveMx(host: string) {
    const { out, two } = await ask(host, 15)
    return out.map((one) => ({ priority: two(one.at), exchange: one.name(one.at + 2) }))
  },
  async resolveNs(host: string) {
    const { out } = await ask(host, 2)
    return out.map((one) => one.name(one.at))
  },
  async resolveTxt(host: string) {
    const { out, data } = await ask(host, 16)
    return out.map(({ at, size }) => {
      const parts: string[] = []
      for (let n = at; n < at + size; n += (data[n] ?? 0) + 1)
        parts.push(Buffer.from(data.subarray(n + 1, n + 1 + (data[n] ?? 0))).toString('utf8'))
      return parts
    })
  },
  async resolve4(host: string) {
    return (await platform().wire.lookup(host)).filter((one) => !one.includes(':'))
  },
  async resolve6(host: string) {
    return (await platform().wire.lookup(host)).filter((one) => one.includes(':'))
  },
  async lookup(host: string, options: { all?: boolean } | number = {}) {
    const all = (await platform().wire.lookup(host)).map((address) => ({
      address,
      family: address.includes(':') ? 6 : 4,
    }))
    if (!all[0]) throw none(host)
    return typeof options === 'object' && options.all ? all : all[0]
  },
}
export const { resolveMx, resolveNs, resolveTxt, resolve4, resolve6, lookup } = promises
export default { ...promises, promises }

/** The older way, with a function that is called at the end. */
export const old = {
  promises,
  resolve4: (host: string, done: Done<string[]>) =>
    void promises.resolve4(host).then((found) => done(null, found), done),
  resolve6: (host: string, done: Done<string[]>) =>
    void promises.resolve6(host).then((found) => done(null, found), done),
  lookup(host: string, options: { all?: boolean } | Done<unknown>, then?: Done<unknown>) {
    const done = typeof options === 'function' ? options : then!
    const how = typeof options === 'function' ? {} : options
    void promises.lookup(host, how).then(
      (found) =>
        Array.isArray(found) ? done(null, found) : done(null, found.address, found.family),
      done,
    )
  },
}
