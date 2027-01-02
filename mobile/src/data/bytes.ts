/* Bytes as text and back. Nothing in here needs the mail engine. */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const PLACE = new Uint8Array(256)
Array.from(LETTERS).forEach((one, n) => (PLACE[one.charCodeAt(0)] = n))
PLACE['-'.charCodeAt(0)] = 62
PLACE['_'.charCodeAt(0)] = 63

export function base64(data: Uint8Array) {
  const parts: string[] = []
  // In pieces, a picture has too many letters for one go.
  for (let from = 0; from < data.length; from += 24_576) {
    let text = ''
    const end = Math.min(data.length, from + 24_576)
    for (let n = from; n < end; n += 3) {
      const a = data[n]!
      const b = data[n + 1]
      const c = data[n + 2]
      text += LETTERS[a >> 2]! + LETTERS[((a & 3) << 4) | ((b ?? 0) >> 4)]!
      text += b === undefined ? '=' : LETTERS[((b & 15) << 2) | ((c ?? 0) >> 6)]!
      text += c === undefined ? '=' : LETTERS[c & 63]!
    }
    parts.push(text)
  }
  return parts.join('')
}

/** Also reads the kind that can stand in an address. */
export function bytes(text: string) {
  const clean = text.replace(/[^\w+/-]/g, '')
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4))
  let at = 0
  for (let n = 0; n < clean.length; n += 4) {
    const [a = 0, b = 0, c = 0, d = 0] = [0, 1, 2, 3].map((one) => PLACE[clean.charCodeAt(n + one)])
    const all = (a << 18) | (b << 12) | (c << 6) | d
    if (at < out.length) out[at++] = all >> 16
    if (at < out.length) out[at++] = (all >> 8) & 255
    if (at < out.length) out[at++] = all & 255
  }
  return out
}
export const url64 = (data: Uint8Array) =>
  base64(data).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export const utf8 = (text: string) => new TextEncoder().encode(text)
export const fromUtf8 = (data: Uint8Array) => new TextDecoder().decode(data)
