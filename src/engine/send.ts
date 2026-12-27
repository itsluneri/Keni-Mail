import { randomUUID } from 'node:crypto'
import nodemailer from 'nodemailer'
import MailComposer from 'nodemailer/lib/mail-composer'
import type { Draft, Server } from '../shared/types.ts'
import { encryption } from './server.ts'
import type { AccountRow } from './db.ts'
import { htmlToText } from './text.ts'

export type SmtpAuth = { user: string; pass?: string; accessToken?: string }

export function smtpTransport(server: Server, auth: SmtpAuth) {
  return nodemailer.createTransport({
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
  const raw = await new MailComposer({ from, to, subject, text }).compile().build()
  return { raw, envelope: { from: account.email, to: [to] } }
}

export async function buildMessage(draft: Draft, account: AccountRow) {
  const html = htmlOf(draft)
  const domain = account.email.split('@')[1] ?? 'localhost'
  const messageId = `<${randomUUID()}@${domain}>`
  const composer = new MailComposer({
    from: { name: account.name, address: account.email },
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
  })
  const raw = await composer.compile().build()
  const to = [...draft.to, ...draft.cc, ...draft.bcc].map((one) => one.address)
  return { raw, messageId, envelope: { from: account.email, to } }
}
