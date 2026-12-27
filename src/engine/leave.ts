import { outside } from './logos.ts'

export type Ways = { web: string; mail: string }

const MOST = 200

export function waysOut(header: string): Ways {
  const links = (header.match(/<[^<>]+>/g) ?? []).map((one) => one.slice(1, -1).trim())
  return {
    web: links.find((one) => /^https?:\/\//i.test(one)) ?? '',
    mail: links.find((one) => /^mailto:/i.test(one)) ?? '',
  }
}

export const isOneClick = (headers: Record<string, string>) =>
  /list-unsubscribe\s*=\s*one-click/i.test(headers['list-unsubscribe-post'] ?? '')

export function readMailto(link: string) {
  const [raw = '', query = ''] = link.replace(/^mailto:/i, '').split(/\?(.*)/s)
  const plain = (text: string) => {
    try {
      return decodeURIComponent(text)
    } catch {
      return text
    }
  }
  const address = plain(raw).trim()
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(address)) return null
  const fields = new Map(
    query.split('&').map((one) => {
      const [name = '', value = ''] = one.split(/=(.*)/s)
      return [name.toLowerCase(), plain(value).replace(/\s+/g, ' ').trim().slice(0, MOST)]
    }),
  )
  return {
    address,
    subject: fields.get('subject') || 'unsubscribe',
    body: fields.get('body') || 'unsubscribe',
  }
}

export async function postOneClick(link: string) {
  const at = new URL(link)
  if (at.protocol !== 'https:' || !(await outside(at.hostname))) return false
  const answer = await fetch(at, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': 'Mozilla/5.0 (compatible; MonoMail)',
    },
    body: 'List-Unsubscribe=One-Click',
    signal: AbortSignal.timeout(12_000),
  })
  await answer.body?.cancel()
  return answer.ok
}
