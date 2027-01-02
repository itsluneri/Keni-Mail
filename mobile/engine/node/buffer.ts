import { Buffer as Plain } from 'buffer/'

/** The same as in Node, which also knows the kind of Base64 that can stand in an address. */
const toString = Plain.prototype.toString
const from = Plain.from as (...args: unknown[]) => Plain
Plain.prototype.toString = function (this: Plain, encoding?: string, ...rest: number[]) {
  if (encoding !== 'base64url') return toString.call(this, encoding as never, ...rest)
  return toString.call(this, 'base64', ...rest).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
} as typeof toString
Plain.from = ((data: unknown, encoding?: unknown, size?: unknown) =>
  from(data, encoding === 'base64url' ? 'base64' : encoding, size)) as typeof Plain.from
const isEncoding = Plain.isEncoding
Plain.isEncoding = ((name: string) => name === 'base64url' || isEncoding(name)) as never

// A piece cut out of it is one of these again. Android’s JavaScript gives back plain bytes, and their text would be
// a row of numbers.
const cut = Uint8Array.prototype.subarray
Plain.prototype.subarray = function (this: Plain, ...args: [number?, number?]) {
  return Object.setPrototypeOf(cut.apply(this, args), Plain.prototype)
} as never

export { Plain as Buffer }
export default { Buffer: Plain }
