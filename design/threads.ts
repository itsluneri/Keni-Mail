import { SIGNATURE } from '../src/shared/draft.ts'
import { endOf } from '../src/shared/files.ts'
import type { Address, Draft, Message } from '../src/shared/types.ts'
import type { Mail } from './mails.ts'
import { source } from './source.ts'

/** A whole conversation, in the shape the engine has it (src/shared/types.ts). */
export const threadOf = (mail: Mail) => source.thread(mail)
export const verdictOf = (mail: Mail) => source.verdict(mail)
export const addressOf = (mail: Mail) => source.address(mail)
export const person = (mail: Mail): Address => ({ name: mail.who, address: addressOf(mail) })

export const TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  zip: 'application/zip',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ics: 'text/calendar',
}

export const blank: Message = {
  id: 0,
  messageId: '',
  references: '',
  subject: '',
  from: { name: '', address: '' },
  to: [],
  cc: [],
  replyTo: [],
  date: 0,
  mine: false,
  known: true,
  unread: false,
  starred: false,
  loaded: true,
  html: '',
  text: '',
  snippet: '',
  attachments: [],
  unsubscribe: '',
  left: 0,
  images: false,
  draft: false,
  logo: '',
  verdict: 'ok',
  why: [],
  sensitive: '',
}

/** The words of a mail, without its tags and without the signature. */
export function wordsOf(html: string) {
  const { body } = new DOMParser().parseFromString(
    html.replace(/<(br|\/div|\/p|\/li)\b/gi, '\n$&'),
    'text/html',
  )
  body.querySelectorAll(`.${SIGNATURE}`).forEach((one) => one.remove())
  return (body.textContent ?? '').trim()
}

let written = 900_000
/** What was just sent, as it stands in the conversation from then on. */
export function sentBy(draft: Draft, at: number): Message {
  const id = ++written
  const text = wordsOf(draft.html)
  return {
    ...blank,
    id,
    messageId: `<${id}@example.com>`,
    subject: draft.subject,
    from: draft.from ?? { name: '', address: 'hi@keni.app' },
    to: draft.to,
    cc: draft.cc,
    date: at || Date.now(),
    mine: true,
    html: draft.html,
    text,
    snippet: text.replace(/\s+/g, ' '),
    attachments: draft.files.map(({ name, size }, n) => ({
      id: id * 10 + n,
      name,
      type: TYPES[endOf(name)] ?? 'application/octet-stream',
      size,
      cid: '',
      inline: false,
    })),
  }
}
