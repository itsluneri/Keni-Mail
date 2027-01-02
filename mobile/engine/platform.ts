import type { SQLiteDatabase } from 'expo-sqlite'

/** Connections, as the phone gives them. Everything above that is the same as on the computer. */
export type Wire = {
  /** Connects, and encrypts right away if `secure`. Says which number the connection has. */
  open(host: string, port: number, secure: boolean): Promise<number>
  /** Encrypts a connection that is open already. What is being read then is read encrypted. */
  secure(id: number, host: string): Promise<void>
  /** What comes next, or null when the other side is done. */
  read(id: number): Promise<Uint8Array | null>
  write(id: number, data: Uint8Array): Promise<void>
  close(id: number): Promise<void>
  /** Waits for visitors, only from this phone itself. */
  listen(port: number): Promise<{ id: number; port: number }>
  accept(id: number): Promise<number | null>
  lookup(host: string): Promise<string[]>
  /** The answer of the name server the way it came. */
  records(host: string, type: number): Promise<Uint8Array>
}

export type Files = {
  exists(path: string): boolean
  read(path: string): Promise<Uint8Array>
  write(path: string, data: Uint8Array): Promise<void>
  size(path: string): number
  list(path: string): string[]
  remove(path: string): void
  folder(path: string): void
  copy(from: string, to: string): Promise<void>
}

export type Platform = {
  wire: Wire
  files: Files
  database(path: string): Pick<SQLiteDatabase, 'execSync' | 'prepareSync' | 'closeSync'>
  random(count: number): Uint8Array
  fetch: typeof fetch
}

let given: Platform | undefined

export function setPlatform(platform: Platform) {
  given = platform
}
export function platform() {
  if (!given) throw new Error('The mail engine was started without a phone.')
  return given
}
