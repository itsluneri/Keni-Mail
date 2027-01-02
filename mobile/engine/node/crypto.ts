import { hmac } from '@noble/hashes/hmac.js'
import { md5, sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha512 } from '@noble/hashes/sha2.js'
import { platform } from '../platform.ts'

const KINDS = { md5, sha1, sha256, sha512 }
const kind = (name: string) => {
  const found = KINDS[name.toLowerCase().replace('-', '') as keyof typeof KINDS]
  if (!found) throw new Error(`The phone can’t make a ${name}.`)
  return found
}
const bytes = (data: string | Uint8Array, encoding?: BufferEncoding) =>
  typeof data === 'string' ? Buffer.from(data, encoding ?? 'utf8') : data

type Running = { update(data: Uint8Array): unknown; digest(): Uint8Array }
class Hash {
  #run: Running
  constructor(run: Running) {
    this.#run = run
  }
  update(data: string | Uint8Array, encoding?: BufferEncoding) {
    this.#run.update(new Uint8Array(bytes(data, encoding)))
    return this
  }
  digest(encoding?: BufferEncoding) {
    const out = Buffer.from(this.#run.digest())
    return encoding ? out.toString(encoding) : out
  }
}

export const createHash = (name: string) => new Hash(kind(name).create())
export const createHmac = (name: string, key: string | Uint8Array) =>
  new Hash(hmac.create(kind(name), new Uint8Array(bytes(key))))
export const getHashes = () => Object.keys(KINDS)
export const randomBytes = (count: number) => Buffer.from(platform().random(count))
export const randomFillSync = (into: Uint8Array) => {
  into.set(platform().random(into.length))
  return into
}
export function randomUUID() {
  const data = platform().random(16)
  data[6] = (data[6]! & 15) | 64
  data[8] = (data[8]! & 63) | 128
  const hex = Buffer.from(data).toString('hex')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}
export function randomInt(from: number, to?: number) {
  const [low, high] = to === undefined ? [0, from] : [from, to]
  return low + (Buffer.from(platform().random(6)).readUIntBE(0, 6) % (high - low))
}
export const timingSafeEqual = (a: Uint8Array, b: Uint8Array) => {
  if (a.length !== b.length) throw new RangeError('They have to be equally long.')
  let off = 0
  for (let n = 0; n < a.length; n++) off |= a[n]! ^ b[n]!
  return !off
}
const never = () => {
  throw new Error('The phone can’t do that.')
}
export const createSign = never
export const createPrivateKey = never
export const sign = never
export default {
  createHash,
  createHmac,
  getHashes,
  randomBytes,
  randomFillSync,
  randomUUID,
  randomInt,
  timingSafeEqual,
  createSign,
  createPrivateKey,
  sign,
}
