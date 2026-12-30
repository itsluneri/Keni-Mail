import { createHash } from 'node:crypto'
import type { SendMailOptions } from 'nodemailer'
import type { Address, Draft, Server } from '../shared/types.ts'
import { encryption } from './server.ts'
import type { AccountRow } from './db.ts'
import { htmlToText } from './text.ts'

/** Only loaded when something goes out. */
async function composer(options: SendMailOptions) {
  const { default: MailComposer } = await import('nodemailer/lib/mail-composer')
  return new MailComposer(options).compile()
}

export type SmtpAuth = { user: string; pass?: string; accessToken?: string }

/** `said` hears every command that goes to the server, without the password. */
export async function smtpTransport(server: Server, auth: SmtpAuth, said?: (line: string) => void) {
  const { default: nodemailer } = await import('nodemailer')
  const quiet = () => {}
  const hear = (entry: { tnx?: string }, line: unknown) => {
    if (entry.tnx === 'client') said?.(String(line))
  }
  return nodemailer.createTransport({
    ...(said
      ? {
          transactionLog: true,
          logger: {
            level: quiet,
            trace: quiet,
            debug: hear,
            info: quiet,
            warn: quiet,
            error: quiet,
            fatal: quiet,
          },
        }
      : {}),
    host: server.host,
    port: server.port,
    secure: server.security === 'tls',
    requireTLS: server.security === 'starttls',
    ignoreTLS: server.security === 'none',
    tls: encryption(server),
    connectionTimeout: 20_000,
    greetingTimeout: 15_000,
    socketTimeout: 60_000,
    auth: auth.accessToken
      ? { type: 'OAuth2', user: auth.user, accessToken: auth.accessToken }
      : { user: auth.user, pass: auth.pass ?? '' },
  })
}

const STYLES: Record<string, string> = {
  h1: 'margin:16px 0 8px;font-size:20px;line-height:1.4',
  h2: 'margin:16px 0 8px;font-size:17px;line-height:1.4',
  h3: 'margin:12px 0 4px;font-size:15px;line-height:1.5',
  h4: 'margin:12px 0 4px;font-size:14px;line-height:1.6',
  ul: 'margin:4px 0;padding-left:24px',
  ol: 'margin:4px 0;padding-left:24px',
  blockquote: 'margin:8px 0;padding-left:12px;border-left:2px solid #ddd',
  code: 'font-family:Menlo,Consolas,monospace;font-size:13px',
  pre: 'margin:8px 0;padding:10px 12px;border:1px solid #ddd;border-radius:6px;font-family:Menlo,Consolas,monospace;font-size:13px;line-height:1.5;white-space:pre-wrap',
  hr: 'margin:16px 0;border:0;border-top:1px solid #ddd',
}

export const dress = (html: string) =>
  html
    .replace(
      /<(h[1-4]|ul|ol|blockquote|code|pre|hr)>/g,
      (_, tag: string) => `<${tag} style="${STYLES[tag]}">`,
    )
    .split('<pre')
    .map((part, index) => {
      const end = index ? part.indexOf('</pre>') : 0
      return part.slice(0, end).replace(/\n/g, '<br>') + part.slice(end)
    })
    .join('<pre')

const STYLE =
  'font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:14px;line-height:1.6'

export const htmlOf = (draft: Draft) =>
  `<div style="${STYLE}">${dress(draft.html)}</div>${draft.quote}`

export async function plainMessage(account: AccountRow, to: string, subject: string, text: string) {
  const from = { name: account.name, address: account.email }
  const raw = await (await composer({ from, to, subject, text })).build()
  return { raw, envelope: { from: account.email, to: [to] } }
}

/** An answer to an invitation. Calendars read the file, people read the text. */
export async function inviteAnswer(
  account: AccountRow,
  me: string,
  to: string,
  subject: string,
  text: string,
  file: string,
) {
  const from = { name: account.name, address: me }
  const made = await composer({
    from,
    to,
    subject,
    text,
    icalEvent: { method: 'REPLY', filename: 'invite.ics', content: file },
  })
  const raw = await made.build()
  return { raw, envelope: { from: me, to: [to] } }
}

/** The answer for someone who writes while you’re away. */
export async function awayMessage(
  account: AccountRow,
  me: string,
  to: Address,
  mail: { subject: string; messageId: string; references: string },
) {
  const { subject, text } = account.away
  const made = await composer({
    from: senderOf(account, me) ?? { name: account.name, address: account.email },
    to,
    subject: subject.trim() || `Out of office: ${mail.subject || 'your mail'}`,
    text: text.trim(),
    headers: { 'Auto-Submitted': 'auto-replied', 'X-Auto-Response-Suppress': 'All' },
    ...(mail.messageId
      ? { inReplyTo: mail.messageId, references: `${mail.references} ${mail.messageId}`.trim() }
      : {}),
  })
  const raw = await made.build()
  return { raw, envelope: { from: me, to: [to.address] } }
}

/** Your name and one of your addresses, or null when that one isn’t yours anymore. */
export function senderOf(account: AccountRow, address = account.email) {
  if (address.toLowerCase() === account.email.toLowerCase())
    return { name: account.name, address: account.email }
  const alias = account.aliases.find((one) => one.address === address.toLowerCase())
  if (!alias || alias.by === 'nobody') return null
  return { name: alias.name || account.name, address: alias.address }
}

export async function buildMessage(draft: Draft, account: AccountRow) {
  const from = senderOf(account, draft.from?.address)
  if (!from)
    throw new Error(`${draft.from?.address} isn’t one of your addresses anymore. Pick another one.`)
  const html = htmlOf(draft)
  const domain = from.address.split('@')[1] ?? 'localhost'
  // The same mail keeps its ID when it’s sent again, so nobody gets it twice.
  const mark = [draft.id, draft.to, draft.cc, draft.bcc, draft.subject, html, draft.files]
  const id = createHash('sha256').update(JSON.stringify(mark)).digest('hex').slice(0, 32)
  const messageId = `<${id}@${domain}>`
  const options = {
    from,
    to: draft.to,
    cc: draft.cc,
    bcc: draft.bcc,
    subject: draft.subject,
    messageId,
    date: new Date(),
    html,
    text: htmlToText(html),
    attachDataUrls: true,
    attachments: draft.files.map((file) => ({ filename: file.name, path: file.path })),
    ...(draft.inReplyTo ? { inReplyTo: draft.inReplyTo } : {}),
    ...(draft.references ? { references: draft.references } : {}),
  }
  const raw = await (await composer(options)).build()
  /** With Bcc in it, for your own copy in Sent. */
  let own = raw
  if (draft.bcc.length) {
    const node = await composer(options)
    node.keepBcc = true
    own = await node.build()
  }
  const to = [...draft.to, ...draft.cc, ...draft.bcc].map((one) => one.address)
  return { raw, own, messageId, envelope: { from: from.address, to } }
}
