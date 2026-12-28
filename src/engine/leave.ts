import { hostOf, siteOf } from '../shared/domain.ts'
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

const LEAVE = /unsub|opt-?out|sign-?off|remove|leave|abmeld|abbestell|desinscri|desabonn/i

/** Goes to the sender’s own site, or says nothing but "unsubscribe" to the service they use. */
export function isPlainLeave(to: { address: string; subject: string; body: string }, who: string) {
  const short = (text: string) => text.split(' ').length < 3
  if (!short(to.subject) && !/unsubscribe/i.test(to.subject)) return false
  if (!short(to.body)) return false
  return siteOf(hostOf(to.address)) === siteOf(hostOf(who)) || LEAVE.test(to.address + to.subject)
}

export async function postOneClick(link: string) {
  const at = new URL(link)
  if (at.protocol !== 'https:' || !(await outside(at.hostname))) return false
  const answer = await fetch(at, {
    method: 'POST',
    redirect: 'manual',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent': 'Mozilla/5.0 (compatible; KeniMail)',
    },
    body: 'List-Unsubscribe=One-Click',
    signal: AbortSignal.timeout(12_000),
  })
  await answer.body?.cancel()
  return answer.ok
}
