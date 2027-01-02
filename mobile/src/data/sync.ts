import { gcm } from '@noble/ciphers/aes.js'
import { bytes, fromUtf8, url64, utf8 } from './bytes.ts'
import type { Handover } from './source.ts'

/** The connections of the phone, or something that does the same. */
export type Lines = {
  open(host: string, port: number, secure: boolean): Promise<number>
  read(id: number): Promise<Uint8Array | null>
  write(id: number, data: Uint8Array): Promise<void>
  close(id: number): Promise<void>
}
/** What the code on the computer says. */
export type Place = { port: number; key: Uint8Array; hosts: string[] }

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|127\.0\.0\.1$)/
const WAIT = 8000
/** The computer asks whether this is the right phone, and somebody has to get up and answer. */
const DECIDE = 120_000
const MOST = 2_000_000

/** Reads what was scanned. Null when it is some other code. */
export function placeIn(text: string): Place | null {
  const query = /^keni-mail:\/\/sync\?(.+)$/.exec(text.trim())?.[1]
  if (!query) return null
  const of = Object.fromEntries(
    query
      .split('&')
      .map((one) => [one.slice(0, one.indexOf('=')), one.slice(one.indexOf('=') + 1)]),
  ) as Record<string, string | undefined>
  const key = bytes(of.k ?? '')
  const port = Number(of.p)
  // A code could be made by anybody, so it only ever leads to a computer in the same network.
  const hosts = (of.h ?? '').split(',').filter((one) => PRIVATE.test(one) && /^[\d.]+$/.test(one))
  if (of.v !== '1' || key.length !== 32 || !hosts.length) return null
  if (!Number.isInteger(port) || port < 1 || port > 65_535) return null
  return { port, key, hosts: hosts.slice(0, 4) }
}

type Who = 'phone' | 'computer'
const about = (who: Who) => utf8(`keni-sync-1 ${who}`)
export function seal(key: Uint8Array, who: Who, value: unknown, nonce: Uint8Array) {
  const sealed = gcm(key, nonce, about(who)).encrypt(utf8(JSON.stringify(value)))
  const all = new Uint8Array(nonce.length + sealed.length)
  all.set(nonce)
  all.set(sealed, nonce.length)
  return url64(all)
}
export function unseal(key: Uint8Array, who: Who, text: string): unknown {
  const all = bytes(text)
  return JSON.parse(fromUtf8(gcm(key, all.slice(0, 12), about(who)).decrypt(all.slice(12))))
}

/** Gives up after a while. */
async function within<T>(ms: number, job: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new Error('It took too long.')), ms)
  })
  try {
    return await Promise.race([job, late])
  } finally {
    clearTimeout(timer)
  }
}

/** Asks one address of the computer. */
async function ask(lines: Lines, host: string, port: number, body: string, there: () => void) {
  let id: number | undefined
  let over = false
  const opening = lines.open(host, port, false).then((got) => {
    id = got
    // It came after everybody had given up.
    if (over) void lines.close(got)
    return got
  })
  opening.catch(() => {})
  const talk = async () => {
    const line = await within(WAIT, opening)
    const head = [
      'POST /sync HTTP/1.1',
      `Host: ${host}:${port}`,
      'Content-Type: text/plain',
      `Content-Length: ${body.length}`,
      'Connection: close',
    ]
    await lines.write(line, utf8(`${head.join('\r\n')}\r\n\r\n${body}`))
    there()
    let text = ''
    for (let part = await lines.read(line); part; part = await lines.read(line)) {
      // Everything in an answer is plain letters.
      for (let n = 0; n < part.length; n += 8192)
        text += String.fromCharCode(...part.subarray(n, n + 8192))
      if (text.length > MOST) throw new Error('That was too much.')
      const end = text.indexOf('\r\n\r\n')
      const size = /\r\ncontent-length: *(\d+)/i.exec(text.slice(0, end + 2))?.[1]
      if (end > 0 && size && text.length >= end + 4 + Number(size)) break
    }
    const end = text.indexOf('\r\n\r\n')
    return { code: Number(/^HTTP\/1\.\d (\d+)/.exec(text)?.[1] ?? 0), body: text.slice(end + 4) }
  }
  try {
    return await within(WAIT + DECIDE, talk())
  } finally {
    over = true
    if (id !== undefined) void lines.close(id).catch(() => {})
  }
}

/** Gets accounts and settings from the computer that showed the code. */
export async function fetchAll(
  lines: Lines,
  { port, key, hosts }: Place,
  device: string,
  random: (count: number) => Uint8Array,
  /** The computer is there and asks whether this is the right phone. */
  there: () => void = () => {},
): Promise<Handover> {
  const tries = hosts.map(async (host) => {
    const body = seal(key, 'phone', { v: 1, device }, random(12))
    const found = await ask(lines, host, port, body, there)
    // Something else may live at one of the other addresses.
    if (found.code !== 200)
      throw Object.assign(new Error('No'), { old: found.code === 403 || found.code === 410 })
    return unseal(key, 'computer', found.body) as { v: number } & Handover
  })
  try {
    const { accounts, settings } = await Promise.any(tries)
    return { accounts: Array.isArray(accounts) ? accounts : [], settings: settings ?? {} }
  } catch (error) {
    const all = (error as { errors?: { old?: boolean }[] }).errors ?? []
    throw new Error(
      all.some((one) => one.old)
        ? 'Your computer said no, or this code is too old. Show a new one there.'
        : 'Your computer can’t be reached. Is your phone in the same wifi, and is the code still open there? Windows may also ask whether Keni Mail is allowed.',
      { cause: error },
    )
  }
}
