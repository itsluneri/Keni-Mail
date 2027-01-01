import type { Mail } from './mails.ts'
import { settings, type Rule } from './settings.ts'
import { addressOf } from './threads.ts'

/** A comma means “or”. */
const words = (text: string) =>
  text
    .split(',')
    .map((one) => one.trim().toLowerCase())
    .filter(Boolean)

const said = (text: string) => {
  const [first = '', ...more] = words(text)
  return more.length > 1 ? `${first} or ${more.length} others` : [first, ...more].join(' or ')
}

/** “Mail from @shop.com with “invoice”” */
export const aboutRule = ({ from, subject }: Rule) =>
  ['Mail', from.trim() && `from ${said(from)}`, subject.trim() && `with “${said(subject)}”`]
    .filter(Boolean)
    .join(' ')

/** What happens with it, in a few words. */
export function doesRule({ to, label, star, read }: Rule) {
  const name = settings.get().labels.find((one) => one.id === label)?.name
  const all = [
    to && `goes to ${to}`,
    name && `gets the label ${name}`,
    star && 'gets a star',
    read && 'is marked as read',
  ].filter(Boolean)
  return all.join(', ').replace(/^./, (one) => one.toUpperCase())
}

/** Whether a mail in the inbox is one of those. */
export function fitsRule({ on, from, subject }: Rule, mail: Mail) {
  if (!on || mail.place !== 'inbox' || !(from.trim() || subject.trim())) return false
  const address = addressOf(mail).toLowerCase()
  const isWho = (word: string) =>
    word.startsWith('@')
      ? address.endsWith(word)
      : `${mail.who.toLowerCase()} ${address}`.includes(word)
  const any = (text: string, fits: (word: string) => boolean) =>
    !words(text).length || words(text).some(fits)
  return any(from, isWho) && any(subject, (word) => mail.subject.toLowerCase().includes(word))
}

/** The change that takes a mail to one of the mailboxes, or into a folder. */
export function moveTo(name: string): Partial<Mail> {
  const folder = settings.get().folders.find((one) => one.name === name)
  if (folder) return { place: 'folder', folder: folder.id, until: undefined }
  const low = name.toLowerCase()
  if (['important', 'news', 'notifications', 'other'].includes(low))
    return { place: 'inbox', kind: low as Mail['kind'], until: undefined }
  return { place: low as Mail['place'], until: undefined }
}

export const patchOf = ({ to, label, star, read }: Rule): Partial<Mail> => ({
  ...(to && moveTo(to)),
  ...(label && { label }),
  ...(star && { starred: true }),
  ...(read && { unread: false }),
})

/** New mail, the way your rules want it. */
export const sorted = (mail: Mail) => {
  const { rules, blocked } = settings.get()
  if (blocked.includes(addressOf(mail))) return { ...mail, place: 'spam' as const }
  return rules.reduce((it, rule) => (fitsRule(rule, it) ? { ...it, ...patchOf(rule) } : it), mail)
}
