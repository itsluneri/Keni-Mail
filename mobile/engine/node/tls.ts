import { platform } from '../platform.ts'
import { Socket } from './net.ts'

type Options = {
  host?: string
  port?: number
  servername?: string
  socket?: Socket
  timeout?: number
  [other: string]: unknown
}

/** The phone checks the certificate and the name on it. What it doesn’t trust never gets this far. */
export class TLSSocket extends Socket {
  override encrypted = true
  authorized = false

  encrypt(to: Options) {
    const ready = () => {
      this.authorized = true
      this.emit('secureConnect')
      this.emit('secure')
    }
    const plain = to.socket
    if (!plain) {
      this.start(to, true, () => {
        this.emit('connect')
        ready()
      })
      return this
    }
    const { line } = plain
    if (!line) {
      setTimeout(() => this.destroy(new Error('This connection is closed.')), 0)
      return this
    }
    this.take(line)
    this.remoteAddress = plain.remoteAddress
    this.remotePort = plain.remotePort
    platform()
      .wire.secure(line.id, String(to.servername || to.host || plain.remoteAddress))
      .then(ready, (error: Error) => this.destroy(error))
    return this
  }
  getCipher() {
    return { name: 'TLS', standardName: 'TLS', version: 'TLSv1.2' }
  }
  getProtocol() {
    return 'TLSv1.2'
  }
  getPeerCertificate() {
    return {}
  }
  getSession() {
    return undefined
  }
}

export function connect(to: Options, done?: () => void) {
  const socket = new TLSSocket()
  if (done) socket.once('secureConnect', done)
  return socket.encrypt(to)
}
export const checkServerIdentity = () => undefined
export const createSecureContext = () => ({})
export const rootCertificates: string[] = []
export default { connect, TLSSocket, checkServerIdentity, createSecureContext, rootCertificates }
