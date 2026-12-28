import { lookup, resolveTxt } from 'node:dns/promises'
import { isIP } from 'node:net'
import { isPrivate } from '../shared/private.ts'

const SAME: Record<string, string> = {
  'facebookmail.com': 'facebook.com',
  'dropboxmail.com': 'dropbox.com',
  'docusign.net': 'docusign.com',
  'redditmail.com': 'reddit.com',
  'pinterestmail.com': 'pinterest.com',
  'steampowered.com': 'steamcommunity.com',
  'githubsupport.com': 'github.com',
}

export async function outside(host: string) {
  if (isIP(host) || !/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/i.test(host)) return false
  const found = await lookup(host, { all: true })
  return found.length > 0 && found.every((one) => !isPrivate(one.address))
}

async function take(address: string, limit: number, accept: string) {
  let at = new URL(address)
  for (let hop = 0; hop < 5; hop++) {
    if (at.protocol !== 'https:' || at.port || !(await outside(at.hostname))) return null
    const answer = await fetch(at, {
      redirect: 'manual',
      headers: { accept, 'user-agent': 'Mozilla/5.0 (compatible; KeniMail)' },
      signal: AbortSignal.timeout(7000),
    })
    const next = answer.headers.get('location')
    if (answer.status >= 300 && answer.status < 400 && next) {
      await answer.body?.cancel()
      at = new URL(next, at)
      continue
    }
    if (!answer.ok || !answer.body) return null
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of answer.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length
      if (size > limit) {
        if (accept.startsWith('image')) return null
        break
      }
      chunks.push(chunk)
    }
    return { data: Buffer.concat(chunks), url: at }
  }
  return null
}

export function imageType(data: Buffer): string {
  if (data.length < 24) return ''
  if (data.readUInt32BE(0) === 0x89504e47) return data.readUInt32BE(16) >= 32 ? 'image/png' : ''
  if (data.readUInt16BE(0) === 0xffd8) return 'image/jpeg'
  if (data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  if (data.readUInt32LE(0) === 0x00010000) {
    const count = Math.min(data.readUInt16LE(4), 20)
    for (let i = 0; i < count; i++) {
      const width = data[6 + i * 16]
      if (width === 0 || (width !== undefined && width >= 32)) return 'image/x-icon'
    }
    return ''
  }
  const text = data.toString('utf8', 0, 2000)
  return /<svg[\s>]/i.test(text) && !/<html/i.test(text) ? 'image/svg+xml' : ''
}

async function picture(address: string) {
  const got = await take(address, 260_000, 'image/*').catch(() => null)
  const type = got && imageType(got.data)
  return got && type ? `data:${type};base64,${got.data.toString('base64')}` : ''
}

export function iconsIn(html: string, base: URL) {
  const found: { url: string; rank: number }[] = []
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const read = (name: string) =>
      new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
        .exec(tag)
        ?.slice(2)
        .find((one) => one !== undefined) ?? ''
    const rel = read('rel').toLowerCase()
    const href = read('href').replace(/&amp;/g, '&')
    if (!href || href.startsWith('data:') || /mask-icon|fluid/.test(rel) || !/icon/.test(rel))
      continue
    if (/prefers-color-scheme\s*:\s*dark/.test(read('media'))) continue
    const size = Number(/(\d+)x\d+/i.exec(read('sizes'))?.[1] ?? 0)
    const vector = /svg/i.test(`${href} ${read('type')}`)
    const rank = /apple-touch/.test(rel) ? 1000 + size : vector ? 600 : size >= 32 ? size : 10
    try {
      found.push({ url: new URL(href, base).href, rank })
    } catch {}
  }
  return found.sort((a, b) => b.rank - a.rank).map((one) => one.url)
}

async function bimi(site: string) {
  const records = await resolveTxt(`default._bimi.${site}`).catch(() => [])
  const text = records.map((one) => one.join('')).find((one) => /^v=BIMI1/i.test(one))
  const url = /(?:^|;)\s*l=\s*(https:\/\/[^;\s]+)/i.exec(text ?? '')?.[1]
  return url ? picture(url) : ''
}

export async function findLogo(asked: string) {
  const site = SAME[asked] ?? asked
  await lookup(site).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOTFOUND') throw error
  })
  const own = await bimi(site)
  if (own) return own
  const home =
    (await take(`https://${site}/`, 400_000, 'text/html').catch(() => null)) ??
    (await take(`https://www.${site}/`, 400_000, 'text/html').catch(() => null))
  const base = home?.url ?? new URL(`https://${site}/`)
  const list = [
    ...iconsIn(home?.data.toString('utf8') ?? '', base).slice(0, 3),
    new URL('/apple-touch-icon.png', base).href,
    new URL('/favicon.ico', base).href,
  ]
  for (const url of new Set(list)) {
    const found = await picture(url)
    if (found) return found
  }
  return ''
}
