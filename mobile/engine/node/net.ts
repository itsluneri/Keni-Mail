import { Duplex } from './stream.ts'
import EventEmitter from 'events/'
import { platform } from '../platform.ts'

const V4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/

export const isIPv4 = (text: string) => !!V4.exec(text)?.slice(1).every((one) => Number(one) < 256)
export const isIPv6 = (text: string) =>
  text.includes(':') && /^[\da-f:.]+(%\w+)?$/i.test(text) && (text.match(/::/g)?.length ?? 0) < 2
export const isIP = (text: string) => (isIPv4(text) ? 4 : isIPv6(text) ? 6 : 0)

/** One connection. When it is encrypted later, another socket takes it over, with what comes next. */
export type Line = {
  id: number
  owner: Socket | null
  reading: boolean
}

type Options = {
  host?: string
  port?: number
  servername?: string
  timeout?: number
  line?: Line
  [other: string]: unknown
}

export class Socket extends Duplex {
  line: Line | null = null
  connecting = false
  encrypted = false
  remoteAddress: string | undefined
  remotePort: number | undefined
  bytesRead = 0
  bytesWritten = 0
  #wait = 0
  #timer: ReturnType<typeof setTimeout> | undefined
  #opened: Promise<void> | undefined

  constructor(options: Options = {}) {
    super({ allowHalfOpen: false, autoDestroy: true, emitClose: true })
    if (options.line) this.take(options.line)
  }

  /** Becomes the one who gets what comes in. */
  take(line: Line) {
    this.line = line
    line.owner = this
  }

  connect(port: number | Options, host?: unknown, done?: () => void) {
    const to = typeof port === 'object' ? port : { port, host: String(host ?? 'localhost') }
    const then = typeof host === 'function' ? (host as () => void) : done
    if (then) this.once('connect', then)
    this.start(to, false, () => this.emit('connect'))
    return this
  }

  protected start(to: Options, secure: boolean, ready: () => void) {
    this.connecting = true
    this.remoteAddress = to.host
    this.remotePort = Number(to.port)
    if (to.timeout) this.setTimeout(to.timeout)
    const name = (secure && to.servername) || to.host || 'localhost'
    this.#opened = platform()
      .wire.open(name, Number(to.port), secure)
      .then((id) => {
        this.connecting = false
        if (this.destroyed) return platform().wire.close(id)
        this.take({ id, owner: this, reading: false })
        ready()
        this.emit('ready')
        this.#pull()
      })
    this.#opened.catch((error: Error) => {
      this.connecting = false
      this.destroy(error)
    })
  }

  #alive() {
    if (!this.#wait) return
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => this.emit('timeout'), this.#wait)
  }

  #pull() {
    const { line } = this
    if (!line || line.reading || this.destroyed) return
    line.reading = true
    void platform()
      .wire.read(line.id)
      .then((data) => {
        line.reading = false
        line.owner?.got(data)
      })
      // Whatever goes wrong, also in what reads it, has to end the line. Otherwise everybody waits for nothing.
      .catch((error: Error) => {
        line.reading = false
        if (line.owner && !line.owner.destroyed) line.owner.destroy(error)
      })
  }

  /** Something came in. */
  got(data: Uint8Array | null) {
    if (this.destroyed) return
    this.#alive()
    if (!data) return void this.push(null)
    this.bytesRead += data.length
    if (this.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength))) this.#pull()
  }

  override _read() {
    this.#pull()
  }

  override _write(data: Uint8Array, _encoding: string, done: (error?: Error | null) => void) {
    const send = () => {
      if (!this.line) return done(new Error('This connection is closed.'))
      this.#alive()
      this.bytesWritten += data.length
      platform()
        .wire.write(this.line.id, new Uint8Array(data.buffer, data.byteOffset, data.byteLength))
        .then(
          () => done(),
          (error: Error) => done(error),
        )
    }
    if (this.connecting && this.#opened) this.#opened.then(send, done)
    else send()
  }

  override _final(done: () => void) {
    done()
    // Nobody here waits for an answer after saying goodbye.
    setTimeout(() => this.destroy(), 500)
  }

  override _destroy(error: Error | null, done: (error: Error | null) => void) {
    clearTimeout(this.#timer)
    const { line } = this
    if (line && line.owner === this) {
      line.owner = null
      void platform()
        .wire.close(line.id)
        .catch(() => {})
    }
    done(error)
  }

  setTimeout(ms: number, run?: () => void) {
    this.#wait = ms
    clearTimeout(this.#timer)
    if (run) this.once('timeout', run)
    this.#alive()
    return this
  }
  setKeepAlive() {
    return this
  }
  setNoDelay() {
    return this
  }
  ref() {
    return this
  }
  unref() {
    return this
  }
  address() {
    return {}
  }
}

export const connect = (port: number | Options, host?: unknown, done?: () => void) =>
  new Socket().connect(port, host, done)
export const createConnection = connect

/** Only answers this phone itself: the page somebody signs in on comes back to it. */
export class Server extends EventEmitter {
  #id: number | null = null
  #port = 0
  #closed = false
  #open = new Set<Socket>()

  constructor(visitor?: (socket: Socket) => void) {
    super()
    if (visitor) this.on('connection', visitor)
  }
  listen(port = 0, _host?: string, done?: () => void) {
    if (done) this.once('listening', done)
    platform()
      .wire.listen(port)
      .then(
        ({ id, port: got }) => {
          this.#id = id
          this.#port = got
          if (this.#closed) return void platform().wire.close(id)
          this.emit('listening')
          void this.#accept(id)
        },
        (error: Error) => this.emit('error', error),
      )
    return this
  }
  async #accept(id: number) {
    for (;;) {
      const line = await platform()
        .wire.accept(id)
        .catch(() => null)
      if (line === null || this.#closed) return
      const socket = new Socket({ line: { id: line, owner: null, reading: false } })
      this.#open.add(socket)
      socket.on('close', () => this.#open.delete(socket))
      this.emit('connection', socket)
    }
  }
  address() {
    return { address: '127.0.0.1', family: 'IPv4', port: this.#port }
  }
  close(done?: () => void) {
    this.#closed = true
    if (this.#id !== null)
      void platform()
        .wire.close(this.#id)
        .catch(() => {})
    if (done) setTimeout(done, 0)
    return this
  }
  closeAllConnections() {
    for (const one of this.#open) one.destroy()
  }
}
export const createServer = (visitor?: (socket: Socket) => void) => new Server(visitor)

export default { Socket, Server, connect, createConnection, createServer, isIP, isIPv4, isIPv6 }
