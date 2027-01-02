// What the mail libraries ask for, but hardly use.
import EventEmitter from 'events/'
import { Socket, createServer as listen } from './net.ts'

const never = (what: string) => () => {
  throw Object.assign(new Error(`There is no ${what} on a phone.`), { code: 'ENOTSUP' })
}

/* node:os */
export const hostname = () => 'localhost'
export const homedir = () => '/'
export const tmpdir = () => '/'
export const platform = () => 'android'
export const type = () => 'Linux'
export const release = () => ''
export const arch = () => 'arm64'
export const totalmem = () => 0
export const cpus = () => []
export const EOL = '\n'
export const networkInterfaces = () => ({})

/* node:util */
export const promisify =
  (run: (...args: unknown[]) => void) =>
  (...args: unknown[]) =>
    new Promise((resolve, reject) =>
      run(...args, (error: unknown, found: unknown) => (error ? reject(error) : resolve(found))),
    )
export const inspect = (what: unknown) => String(what)
export const format = (...args: unknown[]) => args.map(String).join(' ')
export const inherits = (one: { prototype: object }, from: { prototype: object }) =>
  Object.setPrototypeOf(one.prototype, from.prototype)
export const types = { isUint8Array: (one: unknown) => one instanceof Uint8Array }

/* node:child_process */
export const execFile = never('other program')
export const spawn = never('other program')

/* node:timers/promises and node:module */
const wait = (ms: number, value?: unknown) => new Promise((done) => setTimeout(() => done(value), ms))
export { wait as setTimeout }
export const createRequire = () => never('require')

/* node:url */
export const domainToASCII = (name: string) => {
  try {
    return new URL(`http://${name}`).hostname
  } catch {
    return ''
  }
}
export const parse = (text: string) => {
  const url = new URL(text)
  return { ...url, protocol: url.protocol, hostname: url.hostname, host: url.host, port: url.port, path: url.pathname + url.search, auth: '' }
}
export const fileURLToPath = (url: string) => decodeURIComponent(url.replace(/^file:\/\//, ''))
export const pathToFileURL = (path: string) => new URL(`file://${path}`)
const Url = URL
export { Url as URL }

/* node:http: only for the page somebody signs in on, which comes back to the phone. */
type Visit = { url: string; method: string; headers: Record<string, string> }
class Answer {
  #socket: Socket
  #head = ''
  constructor(socket: Socket) {
    this.#socket = socket
  }
  writeHead(code: number, headers: Record<string, string> = {}) {
    const lines = Object.entries({ ...headers, connection: 'close' }).map(([name, value]) => `${name}: ${value}`)
    this.#head = [`HTTP/1.1 ${code} ${code < 300 ? 'OK' : 'No'}`, ...lines, '', ''].join('\r\n')
    return this
  }
  end(text = '') {
    if (!this.#head) this.writeHead(200)
    this.#socket.end(this.#head + text)
  }
}
export function createServer(visitor?: (visit: Visit, answer: Answer) => void) {
  const server = listen((socket) => {
    let text = ''
    socket.on('error', () => {})
    socket.on('data', (data: Uint8Array) => {
      if (text.length > 65_536) return void socket.destroy()
      text += Buffer.from(data).toString('latin1')
      const end = text.indexOf('\r\n\r\n')
      if (end < 0) return
      const [first = '', ...lines] = text.slice(0, end).split('\r\n')
      const [method = '', url = '/'] = first.split(' ')
      const headers = Object.fromEntries(
        lines.map((one) => [one.slice(0, one.indexOf(':')).toLowerCase(), one.slice(one.indexOf(':') + 1).trim()]),
      )
      server.emit('request', { method, url, headers }, new Answer(socket))
    })
  })
  if (visitor) server.on('request', visitor)
  return server
}
export const request = never('proxy')
export const get = never('proxy')
export class Agent {}

/*
 * node:zlib. Gmail and others offer to pack what goes over the line. The mail library only says yes when there is a
 * createDeflateRaw, so there must be none: one that throws ends every connection right after the sign-in.
 */
export const constants = {}
export const createGunzip = never('packing')
export const createInflate = never('packing')
export const createBrotliDecompress = never('packing')

/* pino, which writes down what happens. Nobody reads that here. */
const quiet = () => {}
export const silent = { trace: quiet, debug: quiet, info: quiet, warn: quiet, error: quiet, fatal: quiet, child: () => silent }
/* socks */
export const SocksClient = { createConnection: never('proxy') }

export { EventEmitter }

// Some ask for all of it at once.
export default {
  hostname,
  homedir,
  tmpdir,
  platform,
  type,
  release,
  arch,
  totalmem,
  cpus,
  EOL,
  networkInterfaces,
  promisify,
  inspect,
  format,
  inherits,
  types,
  execFile,
  spawn,
  createRequire,
  domainToASCII,
  parse,
  fileURLToPath,
  pathToFileURL,
  URL: Url,
  createServer,
  request,
  get,
  Agent,
  constants,
  createGunzip,
  createInflate,
  createBrotliDecompress,
}
