import type { Message } from './types.ts'
import { FREE, hostOf, isSilent, siteOf } from './domain.ts'

const NO_REPLY = [
  /\b(please )?(do not|don['’]t) (reply|respond)( directly)? to this (e-?mail|message|address|notification)/i,
  /\b(this|the) (e-?mail|mailbox|inbox|address)[^.\n]{0,60}(is not|isn['’]t|not) (monitored|attended|checked)/i,
  /\b(unmonitored|unattended) (mailbox|inbox|address|e-?mail)/i,
  /\breplies to this (e-?mail|message|address)[^.\n]{0,50}(not|aren['’]t|won['’]t|cannot|can['’]t)/i,
  /\b(we are |we['’]re )?(unable|not able) to (respond|reply) to (replies|messages|e-?mails?)/i,
  /antworten sie (bitte )?nicht (direkt )?auf diese/i,
  /\bnicht auf diese (e-?mail|nachricht|mail)[^.\n]{0,40}antworten/i,
  /auf diese (e-?mail|nachricht|mail)[^.\n]{0,60}(nicht|keine?)[^.\n]{0,30}(antwort|beantwortet)/i,
  /antworten auf diese (e-?mail|nachricht|adresse)[^.\n]{0,60}nicht/i,
  /ne (pas |r[ée]pondez pas )[^.\n]{0,40}(r[ée]pondre )?(à|a) (ce|cet) (message|e-?mail|courriel)/i,
  /no responda(s)? a este (correo|mensaje|e-?mail)/i,
  /non rispondere a quest[ao] (e-?mail|messaggio)/i,
]

const NO_FORWARD = [
  /\b(do not|don['’]t|must not( be)?|may not be|not to be|please do not) (forward|forwarded|share|distribute|distributed|pass (this|it) on)\b/i,
  /\bnot for (distribution|circulation|sharing)\b/i,
  /\b(strictly|private and|company) confidential\b/i,
  /\bnicht (weiterleiten|weitergeben|weiterzuleiten|weiterzugeben|zur weitergabe)/i,
  /\bstreng vertraulich\b/i,
  /\bvertraulich\b[^.\n]{0,60}\b(behandeln|bestimmt)/i,
  /\bne pas (transf[ée]rer|diffuser)\b/i,
  /\bno reenv[ií]e(s)?\b/i,
]

const FORWARDABLE =
  /(received this|empfangen|erhalten)[^.\n]{0,80}(in error|by mistake|irrt[üu]mlich|fehler)/i

const CONTACT =
  /(^|[._+-])(support|help|hilfe|service|kundenservice|kundendienst|contact|kontakt|info|hello|hallo|care|team|office|feedback|customer[._-]?service|customer[._-]?care)($|[._+-]|\d)/i

const HELP = /(contact|reach|write|e-?mail|questions?|help|support|kontakt|fragen|hilfe|schreib)/i

export type ReplyNote = { text: string; other: string }

const plain = (message: Message) => message.text.replace(/\s+/g, ' ')

export function replyTarget(message: Message) {
  const given = message.replyTo.find((one) => !isSilent(one.address))
  return given ?? message.replyTo[0] ?? message.from
}

export function contactIn(message: Message) {
  const home = siteOf(hostOf(message.from.address))
  const seen = new Map<string, number>()
  const html = message.html.replace(/<style\b[\s\S]*?(?:<\/style\b|$)/gi, '')
  const text = `${message.text.slice(0, 200_000)} ${html.slice(0, 400_000)}`
  for (const found of text.matchAll(/(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+/g)) {
    const address = found[0].toLowerCase().replace(/\.$/, '')
    const host = hostOf(address)
    if (isSilent(address) || address === message.from.address || FREE.has(host)) continue
    if (message.to.some((one) => one.address === address) || siteOf(host) !== home) continue
    const around = text.slice(Math.max(0, found.index - 90), found.index)
    const local = address.slice(0, address.lastIndexOf('@'))
    const score = (CONTACT.test(local) ? 3 : 0) + (HELP.test(around) ? 2 : 0) + 1
    seen.set(address, Math.max(seen.get(address) ?? 0, score))
  }
  const best = [...seen].sort((a, b) => b[1] - a[1])[0]
  return best && best[1] >= 3 ? best[0] : ''
}

export function replyNote(message: Message | undefined): ReplyNote | null {
  if (!message || message.mine) return null
  const to = replyTarget(message)
  const silent = isSilent(to.address)
  const elsewhere = to.address !== message.from.address
  const says = !elsewhere && NO_REPLY.some((one) => one.test(plain(message)))
  if (!silent && !says) {
    if (siteOf(hostOf(to.address)) === siteOf(hostOf(message.from.address))) return null
    return {
      text: `Your answer goes to ${to.address}, not to ${message.from.address}.`,
      other: '',
    }
  }
  return {
    text: silent
      ? `Nobody reads replies to ${to.address}.`
      : 'This mail asks you not to reply. Your answer may not be read.',
    other: contactIn(message),
  }
}

export function forwardNote(message: Message | undefined) {
  if (!message || message.mine) return ''
  if (message.sensitive)
    return `The sender marked this as ${/confidential/i.test(message.sensitive) ? 'confidential' : message.sensitive}.`
  const text = plain(message)
  const rule = NO_FORWARD.some((one) => one.test(text))
  if (!rule || (FORWARDABLE.test(text) && message.unsubscribe)) return ''
  return 'The sender asks you not to pass this on.'
}
