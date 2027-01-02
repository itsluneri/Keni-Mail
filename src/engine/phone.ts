import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { networkInterfaces } from 'node:os'

/** How long one code can be used. */
const LASTS = 5 * 60_000
const TRIES = 5
const MOST = 4096

type Who = 'phone' | 'computer'

/** Only who has the key can read it, and an answer can’t pass as a question. */
export function seal(key: Buffer, who: Who, value: unknown) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from(`keni-sync-1 ${who}`))
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return Buffer.concat([nonce, body, cipher.getAuthTag()]).toString('base64url')
}
export function unseal(key: Buffer, who: Who, text: string): unknown {
  const all = Buffer.from(text, 'base64url')
  if (all.length < 29) throw new Error('Too short.')
  const open = createDecipheriv('aes-256-gcm', key, all.subarray(0, 12))
  open.setAAD(Buffer.from(`keni-sync-1 ${who}`)).setAuthTag(all.subarray(-16))
  return JSON.parse(
    Buffer.concat([open.update(all.subarray(12, -16)), open.final()]).toString('utf8'),
  )
}

const HOME = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/
/** Networks that only exist inside of this computer. */
const VIRTUAL = /vethernet|virtualbox|vmware|docker|wsl|tailscale|zerotier|vpn|loopback/i

/** The addresses of this computer in the network at home, the likely ones first. */
export function addressesHere(all = networkInterfaces()) {
  const rank = (name: string, address: string) =>
    (VIRTUAL.test(name) ? 10 : 0) + (address.startsWith('192.168.') ? 0 : 1)
  return Object.entries(all)
    .flatMap(([name, some]) =>
      (some ?? []).flatMap(({ family, internal, address }) =>
        family === 'IPv4' && !internal && HOME.test(address)
          ? [{ address, rank: rank(name, address) }]
          : [],
      ),
    )
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 4)
    .map((one) => one.address)
}

export type PhoneSync = {
  /** What stands in the QR code. */
  link: string
  /** When it stops working. */
  until: number
  close(): void
}

/**
 * Waits for one phone. `give` is asked for the accounts and settings only once a phone with the right
 * key is there, and may take its time to ask the user. Null means no, and then the code is over too.
 * `gone` says that the phone doesn’t wait anymore. `done` hears its name after it got everything, or
 * nothing when the code ran out.
 */
export async function waitForPhone({
  give,
  done,
  hosts = addressesHere(),
}: {
  give(device: string, gone: AbortSignal): Promise<unknown>
  done(device: string | null): void
  hosts?: string[]
}): Promise<PhoneSync> {
  if (!hosts.length)
    throw new Error('This computer isn’t in a network. Connect it to your wifi first.')
  const key = randomBytes(32)
  let wrong = 0
  let used = false
  let over = false

  const server: Server = createServer((request, response) => {
    const no = (code: number) => response.writeHead(code, { connection: 'close' }).end()
    if (used || over) return no(410)
    if (request.method !== 'POST' || request.url !== '/sync') return no(404)
    let text = ''
    request.setEncoding('latin1')
    request.on('data', (part: string) => {
      text += part
      if (text.length > MOST) request.destroy()
    })
    request.on('error', () => {})
    request.on('end', () => {
      let device: string
      try {
        const said = unseal(key, 'phone', text) as { v?: number; device?: unknown }
        if (said.v !== 1) return no(400)
        device =
          String(said.device ?? '')
            .replace(/\p{Cc}/gu, '')
            .trim()
            .slice(0, 60) || 'Your phone'
      } catch {
        if (++wrong >= TRIES) finish(null)
        return no(403)
      }
      if (used) return no(410)
      used = true
      const gone = new AbortController()
      response.on('close', () => gone.abort())
      give(device, gone.signal).then(
        (all) => {
          if (over || gone.signal.aborted) {
            used = false
            return response.destroy()
          }
          if (all === null) {
            no(403)
            return finish(null)
          }
          const body = seal(key, 'computer', all)
          response.writeHead(200, {
            'content-type': 'text/plain',
            'content-length': body.length,
            'cache-control': 'no-store',
            connection: 'close',
          })
          response.end(body, () => finish(device))
        },
        () => {
          used = false
          no(500)
        },
      )
    })
  })
  server.headersTimeout = 10_000
  server.requestTimeout = 10_000
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '0.0.0.0', resolve)
  })
  const timer = setTimeout(() => finish(null), LASTS)

  function stop() {
    over = true
    clearTimeout(timer)
    key.fill(0)
    server.close()
  }
  function finish(device: string | null) {
    if (over) return
    stop()
    done(device)
  }

  const { port } = server.address() as AddressInfo
  return {
    link: `keni-mail://sync?v=1&p=${port}&k=${key.toString('base64url')}&h=${hosts.join(',')}`,
    until: Date.now() + LASTS,
    close: stop,
  }
}
