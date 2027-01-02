// Stands in for the phone: gives the engine the same things, but from Node.
import { randomBytes } from 'node:crypto'
import { lookup } from 'node:dns/promises'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import tls from 'node:tls'

/** Reads like the phone does: whoever asks gets the next piece, and nobody reads ahead. */
function reader(socket) {
  const parts = []
  const waiting = []
  let end = null
  const give = () => {
    while (waiting.length && (parts.length || end)) {
      const one = waiting.shift()
      if (parts.length) one.resolve(parts.shift())
      else if (end.error) one.reject(end.error)
      else one.resolve(null)
    }
  }
  const got = (data) => {
    parts.push(new Uint8Array(data))
    give()
  }
  const stop = (error) => {
    end ??= { error }
    give()
  }
  socket.on('data', got)
  socket.on('end', () => stop())
  socket.on('close', () => stop())
  socket.on('error', stop)
  return {
    waiting,
    next: () => new Promise((resolve, reject) => (waiting.push({ resolve, reject }), give())),
    off: () => socket.off('data', got),
  }
}

export function phone() {
  const lines = new Map()
  let last = 0
  const keep = (socket) => {
    lines.set(++last, { socket, read: reader(socket) })
    return last
  }
  const wire = {
    open: (host, port, secure) =>
      new Promise((resolve, reject) => {
        const socket = secure
          ? tls.connect({ host, port, rejectUnauthorized: false })
          : net.connect({ host, port })
        socket.once(secure ? 'secureConnect' : 'connect', () => resolve(keep(socket)))
        socket.once('error', reject)
      }),
    secure: (id) =>
      new Promise((resolve, reject) => {
        const line = lines.get(id)
        line.read.off()
        const socket = tls.connect({ socket: line.socket, rejectUnauthorized: false })
        socket.once('error', reject)
        const read = reader(socket)
        // Whoever waits already, or asks from now on, gets what comes encrypted.
        read.waiting.push(...line.read.waiting.splice(0))
        line.read = read
        socket.once('secureConnect', () => {
          line.socket = socket
          resolve()
        })
      }),
    read: (id) => lines.get(id)?.read.next() ?? Promise.resolve(null),
    write: (id, data) =>
      new Promise((resolve, reject) =>
        lines.get(id).socket.write(data, (error) => (error ? reject(error) : resolve())),
      ),
    close: async (id) => {
      lines.get(id)?.socket.destroy?.()
      lines.get(id)?.server?.close()
      lines.delete(id)
    },
    listen: (port) =>
      new Promise((resolve) => {
        const waiting = []
        const came = []
        const server = net.createServer((socket) => {
          const id = keep(socket)
          const one = waiting.shift()
          if (one) one(id)
          else came.push(id)
        })
        server.listen(port, '127.0.0.1', () => {
          lines.set(++last, { server, accept: () => new Promise((done) => (came.length ? done(came.shift()) : waiting.push(done))) })
          resolve({ id: last, port: server.address().port })
        })
      }),
    accept: (id) => lines.get(id).accept(),
    lookup: async (host) => (await lookup(host, { all: true })).map((one) => one.address),
    records: async () => {
      throw Object.assign(new Error('No name server here'), { code: 'ENOTFOUND' })
    },
  }
  const files = {
    exists: existsSync,
    read: async (path) => new Uint8Array(readFileSync(path)),
    write: async (path, data) => writeFileSync(path, data),
    size: (path) => statSync(path).size,
    list: (path) => readdirSync(path),
    remove: (path) => rmSync(path, { recursive: true }),
    folder: (path) => mkdirSync(path, { recursive: true }),
    copy: async (from, to) => cpSync(from, to),
  }
  return {
    wire,
    files,
    random: (count) => new Uint8Array(randomBytes(count)),
    fetch: (...args) => fetch(...args),
    database(path) {
      const base = new DatabaseSync(path)
      return {
        execSync: (text) => base.exec(text),
        closeSync: () => base.close(),
        prepareSync(text) {
          const it = base.prepare(text)
          return {
            executeSync(args) {
              const reads = it.columns().length > 0
              const rows = reads ? it.all(...args) : []
              const did = reads ? { changes: 0, lastInsertRowid: 0 } : it.run(...args)
              return {
                changes: did.changes,
                lastInsertRowId: did.lastInsertRowid,
                getAllSync: () => rows,
                getFirstSync: () => rows[0] ?? null,
                resetSync() {},
              }
            },
          }
        },
      }
    },
  }
}
