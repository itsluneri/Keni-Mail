import type { FetchMessageObject, MessageAddressObject, MessageStructureObject } from 'imapflow'
import { honest } from '../shared/files.ts'
import type { Address, Sorted } from '../shared/types.ts'

export type TextPart = {
  part: string
  encoding: string
  charset: string
  flowed: boolean
  delSp: boolean
  size: number
  /** Plain text that stands on its own in a mail that also has HTML. */
  plain?: boolean
}

export type FilePart = {
  part: string
  name: string
  type: string
  size: number
  cid: string
  inline: boolean
  encoding: string
}

export type Structure = { text: TextPart[]; html: TextPart[]; files: FilePart[] }

export function readStructure(root: MessageStructureObject | undefined): Structure {
  const out: Structure = { text: [], html: [], files: [] }
  if (!root) return out
  const rich = (node: MessageStructureObject): boolean =>
    node.type.toLowerCase() === 'text/html' ||
    (node.type.toLowerCase() !== 'message/rfc822' && !!node.childNodes?.some(rich))
  const walk = (node: MessageStructureObject, parent: string, twice = false) => {
    const type = node.type.toLowerCase()
    if (node.childNodes?.length && type !== 'message/rfc822') {
      const both = twice || (type === 'multipart/alternative' && rich(node))
      for (const child of node.childNodes) walk(child, type, both)
      return
    }
    const part = node.part ?? '1'
    const attached = node.disposition?.toLowerCase() === 'attachment'
    const name = node.dispositionParameters?.filename ?? node.parameters?.name ?? ''
    if (!attached && !name && (type === 'text/plain' || type === 'text/html')) {
      const text: TextPart = {
        part,
        encoding: node.encoding ?? '7bit',
        charset: node.parameters?.charset ?? 'utf-8',
        flowed: node.parameters?.format?.toLowerCase() === 'flowed',
        delSp: node.parameters?.delsp?.toLowerCase() === 'yes',
        size: node.size ?? 0,
      }
      if (type === 'text/plain') out.text.push(text)
      if (type === 'text/html') out.html.push(text)
      else if (!twice) out.html.push({ ...text, plain: true })
      return
    }
    if (/^application\/(pgp-signature|pkcs7-signature|x-pkcs7-signature)$/.test(type)) return
    const cid = (node.id ?? '').replace(/^<|>$/g, '')
    out.files.push({
      part,
      name: honest(name || fallbackName(type)),
      type,
      size: Math.round((node.size ?? 0) * (node.encoding?.toLowerCase() === 'base64' ? 0.73 : 1)),
      cid,
      inline: !attached && !!cid && type.startsWith('image/') && parent === 'multipart/related',
      encoding: node.encoding ?? '7bit',
    })
  }
  walk(root, '')
  if (out.html.every((one) => one.plain)) out.html = []
  return out
}

function fallbackName(type: string) {
  if (type === 'text/calendar') return 'invite.ics'
  if (type === 'message/rfc822') return 'message.eml'
  const end = type.split('/')[1]?.replace(/^x-|\+.*$/g, '') ?? 'bin'
  return `attachment.${end === 'octet-stream' ? 'bin' : end}`
}

export function readHeaders(raw: Buffer | undefined) {
  const out: Record<string, string> = {}
  if (!raw) return out
  for (const line of raw
    .toString('utf8')
    .replace(/\r?\n[ \t]+/g, ' ')
    .split(/\r?\n/)) {
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const name = line.slice(0, colon).trim().toLowerCase()
    const value = line.slice(colon + 1).trim()
    const before = out[name]
    if (before === undefined) out[name] = value
    else if (name === 'authentication-results') out[name] = `${before}\n${value}`
  }
  return out
}

export const visible = (text: string) =>
  text.replace(/[\p{Cc}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, '')

export function addresses(list: MessageAddressObject[] | undefined): Address[] {
  return (list ?? [])
    .filter((one) => one.address)
    .map((one) => ({
      name: visible(one.name ?? '')
        .slice(0, 200)
        .replace(/^["']|["']$/g, '')
        .trim(),
      address: visible(one.address ?? '')
        .slice(0, 320)
        .toLowerCase(),
    }))
}

/** `incoming` is mail in the inbox. If it took days to get here, it counts from today. */
export function messageDate(message: FetchMessageObject, incoming = false) {
  const internal = message.internalDate ? new Date(message.internalDate).getTime() : NaN
  const sent = message.envelope?.date ? new Date(message.envelope.date).getTime() : NaN
  if (!Number.isFinite(sent)) return Number.isFinite(internal) ? internal : Date.now()
  if (Number.isFinite(internal) && sent > internal + 86_400_000) return internal
  if (incoming && internal > Date.now() - 86_400_000 && sent < internal - 86_400_000)
    return internal
  return sent
}

export const HEADERS = [
  'references',
  'list-unsubscribe',
  'list-unsubscribe-post',
  'list-id',
  'precedence',
  'auto-submitted',
  'x-github-reason',
  'x-auto-response-suppress',
  'feedback-id',
  'authentication-results',
  'received-spf',
  'x-spam-flag',
  'x-spam-status',
  'x-ms-exchange-organization-scl',
  'sensitivity',
]

const NOTIFY_LOCAL =
  /(^|[._+-])(no-?reply|do-?not-?reply|notif(y|ications?)?|alerts?|security|account(s)?|billing|receipts?|invoices?|orders?|shipping|delivery|tracking|verify|verification|service|system|robot|bot|automated|mailer-daemon|postmaster|calendar|reminders?|updates?)($|[._+-])/i
const NOTIFY_HOST =
  /(^|\.)(github\.com|gitlab\.com|linear\.app|atlassian\.net|slack\.com|figma\.com|vercel\.com|sentry\.io|notion\.so|trello\.com|asana\.com|facebookmail\.com|linkedin\.com|x\.com|discord\.com|stripe\.com|paypal\.com|paypal\.de)$/i
const TRANSACTION =
  /(^|[._+-])(notif(y|ications?)?|alerts?|security|account(s)?|billing|receipts?|invoices?|orders?|shipping|tracking|verify|verification)($|[._+-])/i

const PROMO_LOCAL =
  /(^|[._+-])(news|newsletters?|marketing|offers?|deals?|promo(tion)?s?|digest|weekly|daily|campaigns?|aktion(en)?|angebote?|recommendations?|inspiration|magazine?)($|[._+-])/i
const PROMO_SUBJECT =
  /\d ?(%|prozent)|\b(sale|deals?|rabatt\w*|gutschein\w*|coupons?|vouchers?|angebote?|black friday|cyber monday|newsletter|free shipping|gratis\w*|last chance|letzte chance|nur (noch )?heute|now live|jetzt (sichern|entdecken|shoppen))\b/i
const DEED = [
  String.raw`\border (#|no\b|number|confirm|received|update|status|has|is\b|was|shipped|delivered)`,
  String.raw`\byour (order|parcel|package|shipment|delivery|booking|reservation|appointment|payment|refund|receipt|invoice|statement|ticket)\b`,
  String.raw`\b(receipt|invoice) (for|from|#|no\b|\d)`,
  String.raw`\bpayment (received|failed|confirm|due|declined)`,
  String.raw`\b(verification|security|login|log-in|sign-in|confirmation|one-time|access|2fa) code\b`,
  String.raw`\b(verify|confirm|activate) your\b`,
  String.raw`\bpassword (reset|changed)|\b(reset|changed?) your password`,
  String.raw`\bnew (sign-?in|log-?in|device)\b`,
  String.raw`\b(ihre|ihrer|deine|deiner) (bestellung|lieferung|sendung|rechnung|buchung|reservierung|zahlung|quittung|paket|ticket|kontoauszug)`,
  String.raw`\b(ihr|dein) (paket|termin|ticket|einkauf|beleg|kontoauszug|code)\b`,
  String.raw`\b(bestell|versand|zahlungs|buchungs|termin|auftrags|liefer)(best(ä|ae)tigung|status|eingang|erinnerung|nummer)`,
  String.raw`\brechnung (nr|vom|f(ü|ue)r|\d)|\brechnungs(nummer|nr)`,
  String.raw`(best(ä|ae)tigungs|sicherheits|anmelde|verifizierungs|einmal|zugangs)code\b`,
  String.raw`\bpasswort (zur(ü|ue)cksetzen|ge(ä|ae)ndert)|\bneue anmeldung\b`,
  String.raw`\b(unterwegs zu (dir|ihnen)|zugestellt|wurde (versandt|versendet|geliefert))\b`,
]
const DEED_SUBJECT = new RegExp(DEED.join('|'), 'i')

export type Facts = {
  from: string
  to: string[]
  me: string
  subject: string
  bulk: boolean
  auto: boolean
  relayed: boolean
  known: boolean
  replyToMe: boolean
}

export function sortMail(it: Facts): Sorted {
  if (it.known || it.replyToMe) return 'important'
  const at = it.from.lastIndexOf('@')
  const local = it.from.slice(0, at)
  const host = it.from.slice(at + 1)
  if (it.auto || TRANSACTION.test(local)) return 'notifications'
  if (it.bulk && (PROMO_LOCAL.test(local) || PROMO_SUBJECT.test(it.subject))) return 'news'
  if (NOTIFY_HOST.test(host)) return 'notifications'
  if (DEED_SUBJECT.test(it.subject) && (it.bulk || it.relayed)) return 'notifications'
  if (it.bulk || PROMO_LOCAL.test(local)) return 'news'
  if (NOTIFY_LOCAL.test(local) || it.relayed) return 'notifications'
  return it.to.includes(it.me) ? 'important' : 'other'
}

export function classify({
  headers,
  subject = '',
  ...rest
}: Pick<Facts, 'from' | 'to' | 'me' | 'known' | 'replyToMe'> & {
  subject?: string
  headers: Record<string, string>
}): Sorted {
  if (!rest.known && !rest.replyToMe && headers['x-github-reason']) return 'notifications'
  return sortMail({
    ...rest,
    subject,
    bulk:
      !!headers['list-unsubscribe'] ||
      !!headers['list-id'] ||
      /^(bulk|list)$/i.test(headers.precedence ?? ''),
    auto: /^auto-/i.test(headers['auto-submitted'] ?? ''),
    relayed: !!headers['feedback-id'],
  })
}
