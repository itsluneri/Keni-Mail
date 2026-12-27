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
  const walk = (node: MessageStructureObject, parent: string) => {
    const type = node.type.toLowerCase()
    if (node.childNodes?.length && type !== 'message/rfc822') {
      for (const child of node.childNodes) walk(child, type)
      return
    }
    const part = node.part ?? '1'
    const attached = node.disposition?.toLowerCase() === 'attachment'
    const name = node.dispositionParameters?.filename ?? node.parameters?.name ?? ''
    if (!attached && !name && (type === 'text/plain' || type === 'text/html')) {
      out[type === 'text/html' ? 'html' : 'text'].push({
        part,
        encoding: node.encoding ?? '7bit',
        charset: node.parameters?.charset ?? 'utf-8',
        flowed: node.parameters?.format?.toLowerCase() === 'flowed',
        delSp: node.parameters?.delsp?.toLowerCase() === 'yes',
        size: node.size ?? 0,
      })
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

export function messageDate(message: FetchMessageObject) {
  const internal = message.internalDate ? new Date(message.internalDate).getTime() : NaN
  const sent = message.envelope?.date ? new Date(message.envelope.date).getTime() : NaN
  if (!Number.isFinite(sent)) return Number.isFinite(internal) ? internal : Date.now()
  if (Number.isFinite(internal) && sent > internal + 86_400_000) return internal
  return sent
}

export const HEADERS = [
  'references',
  'list-unsubscribe',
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

export function classify(input: {
  from: string
  to: string[]
  me: string
  headers: Record<string, string>
  known: boolean
  replyToMe: boolean
}): Sorted {
  if (input.known || input.replyToMe) return 'important'
  const at = input.from.lastIndexOf('@')
  const local = input.from.slice(0, at)
  const host = input.from.slice(at + 1)
  const bulk =
    !!input.headers['list-unsubscribe'] ||
    !!input.headers['list-id'] ||
    /^(bulk|list)$/i.test(input.headers.precedence ?? '')
  const automatic = /^auto-/i.test(input.headers['auto-submitted'] ?? '')
  if (NOTIFY_HOST.test(host) || input.headers['x-github-reason']) return 'notifications'
  if (automatic || TRANSACTION.test(local)) return 'notifications'
  if (bulk) return 'news'
  if (NOTIFY_LOCAL.test(local) || input.headers['feedback-id']) return 'notifications'
  return input.to.includes(input.me) ? 'important' : 'other'
}
