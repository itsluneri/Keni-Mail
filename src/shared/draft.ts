import { nameOf } from './domain.ts'
import { escapeHtml, textToHtml } from './escape.ts'
import { replyTarget } from './notes.ts'
import type { Account, Address, Alias, Draft, Message, Original, Thread } from './types.ts'

export const SIGNATURE = 'lm-signature'
export const ADDRESS = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/

type From = Pick<Account, 'id' | 'email' | 'signature'> & { aliases?: Alias[] }

/** The address of yours that a mail went to. One that gets a whole domain counts too. */
export const aliasFor = (aliases: Alias[], to: string[]) =>
  aliases.find((one) => to.includes(one.address)) ??
  aliases.find((one) => one.all && to.some((who) => who.endsWith(domainOf(one.address))))

const domainOf = (address: string) => address.slice(address.indexOf('@'))

/** What goes under a mail from one of your addresses. */
export const signatureOf = (from: Pick<From, 'signature' | 'aliases'>, address = '') =>
  from.aliases?.find((one) => one.address === address.toLowerCase())?.signature || from.signature
type Carried = { html: string; left: string[]; date: string }

/** Cuts a list of people at commas, but not inside "Doe, John" or <…>. */
function split(text: string) {
  const parts: string[] = []
  let part = ''
  let quoted = false
  let inside = false
  const end = (by: string) => {
    const before = parts.at(-1)
    // Outlook copies names as Doe, John <john@example.com>
    if (part.includes('<') && before?.endsWith(',') && !before.includes('@'))
      parts[parts.length - 1] = before + part + by
    else parts.push(part + by)
    part = ''
  }
  for (const letter of text) {
    if (letter === '\n') quoted = inside = false
    else if (letter === '"') quoted = !quoted
    else if (letter === '<' && !quoted) inside = true
    else if (letter === '>') inside = false
    if (/[,;\n]/.test(letter) && !quoted && !inside) end(letter)
    else part += letter
  }
  end('')
  return parts
    .map((one) => one.replace(/[,;\s]+$/, ''))
    .flatMap((one) => {
      const words = one.trim().split(/\s+/)
      return words.length > 1 && words.every((word) => ADDRESS.test(word)) ? words : [one]
    })
}

export function people(text: string): Address[] {
  return split(text)
    .map((one) => {
      const full = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(one)
      return full
        ? { name: full[1]?.trim() ?? '', address: full[2]?.trim() ?? '' }
        : { name: '', address: one.trim() }
    })
    .filter((one) => one.address)
}

export function signatureHtml(text: string) {
  if (!text.trim()) return ''
  return `<div class="${SIGNATURE}" style="color:#666">${textToHtml(text.trim())}</div>`
}

export function bodyHtml(html: string, signature: string) {
  const end = signatureHtml(signature)
  return `${html}${end ? `<div><br></div>${end}` : ''}`
}

export function blankDraft(from: From, patch: Partial<Draft> = {}): Draft {
  return {
    id: crypto.randomUUID(),
    accountId: from.id,
    to: [],
    cc: [],
    bcc: [],
    subject: '',
    html: bodyHtml('<div><br></div>', signatureOf(from, patch.from?.address)),
    quote: '',
    files: [],
    inReplyTo: '',
    references: '',
    threadId: '',
    serverId: 0,
    state: 'draft',
    sendAt: 0,
    updated: 0,
    error: '',
    ...patch,
  }
}

const unique = (list: Address[], skip: string[]) => {
  const seen = new Set(skip.map((one) => one.toLowerCase()))
  return list.filter((one) => {
    const key = one.address.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

const prefixed = (prefix: string, subject: string) =>
  new RegExp(`^${prefix}:`, 'i').test(subject) ? subject : `${prefix}: ${subject}`

const chain = (message: Message) =>
  [message.references, message.messageId].filter(Boolean).join(' ')

const origin = (message: Message): Original => ({
  from: message.from,
  date: message.date,
  logo: message.logo,
  snippet: message.snippet,
  images: message.images,
  wary: !message.mine && message.verdict !== 'ok',
})

export function replyDraft(
  from: From,
  thread: Thread,
  message: Message,
  all: boolean,
  { html, date }: Carried,
): Draft {
  const back = message.replyTo.length > 1 ? message.replyTo : [replyTarget(message)]
  const to = message.mine ? message.to : back
  const aliases = from.aliases ?? []
  const own = [from.email, ...aliases.map((one) => one.address)]
  const others = [...message.to, ...message.cc].filter(
    (one) => !aliasFor(aliases, [one.address.toLowerCase()]),
  )
  const rest = all ? unique(others, [...own, ...to.map((one) => one.address)]) : []
  // Answers from the address they wrote to.
  const seen = (message.mine ? [message.from] : [...message.to, ...message.cc]).map((one) =>
    one.address.toLowerCase(),
  )
  const alias = seen.includes(from.email.toLowerCase())
    ? undefined
    : aliasFor(
        aliases.filter((one) => one.by !== 'nobody'),
        seen,
      )
  return blankDraft(from, {
    ...(alias ? { from: { name: alias.name, address: alias.address } } : {}),
    to: unique(to, []),
    cc: message.mine && all ? message.cc : rest,
    subject: prefixed('Re', message.subject),
    inReplyTo: message.messageId,
    references: chain(message),
    threadId: thread.id,
    original: { ...origin(message), ...(thread.role === 'junk' ? { wary: true } : {}) },
    quote: `<div class="lm-quote"><br><div style="color:#666">On ${date}, ${escapeHtml(nameOf(message.from))} wrote:</div><blockquote type="cite" class="lm-mail" style="margin:8px 0 0;padding-left:12px;border-left:2px solid #ddd">${html}</blockquote></div>`,
  })
}

export function forwardDraft(from: From, message: Message, { html, left, date }: Carried): Draft {
  const list = (some: Address[]) =>
    escapeHtml(
      some.map((one) => (one.name ? `${one.name} <${one.address}>` : one.address)).join(', '),
    )
  const files = message.attachments.filter((one) => !one.inline || left.includes(one.cid))
  return blankDraft(from, {
    subject: prefixed('Fwd', message.subject),
    references: chain(message),
    original: origin(message),
    quote: `<div class="lm-forward"><br><div style="margin-bottom:16px;color:#666"><div>---------- Forwarded message ----------</div><div>From: ${list([message.from])}</div><div>Date: ${date}</div><div>Subject: ${escapeHtml(message.subject)}</div><div>To: ${list(message.to)}</div></div><div class="lm-mail">${html}</div></div>`,
    files: files.map((one) => ({ name: one.name, path: `attachment:${one.id}`, size: one.size })),
  })
}
