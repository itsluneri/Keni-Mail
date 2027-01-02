import { fitsWanted, type Wanted } from '../src/shared/custom.ts'
import { eras } from '../src/shared/eras.ts'
import { isIn, type Mail } from './mails.ts'
import { settings } from './settings.ts'
import { source } from './source.ts'
import { addressOf } from './threads.ts'

export type Sort = 'newest' | 'oldest' | 'unread' | 'starred' | 'files' | 'sender'

export const SORTS: [Sort, string][] = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
  ['unread', 'Unread first'],
  ['starred', 'Starred first'],
  ['files', 'With files first'],
  ['sender', 'By sender'],
]

export const NEEDS = 'Needs you'
/** Not a list of mails, but of everybody who sends newsletters. */
export const LETTERS = 'All newsletters'

/** What it is about, for “Needs you”: they wait for you, nobody has answered you, or you wait. */
const taskOf = (mail: Mail) =>
  mail.place === 'inbox' || mail.place === 'sent' ? source.task(mail)?.kind : undefined

/** Whether it is one that a mailbox of yours wants. Of sent mail it never shows any. */
export function fitsCustom(mail: Mail, want: Wanted) {
  const { place } = mail
  if (want.where === 'inbox' ? place !== 'inbox' : !['inbox', 'archive', 'folder'].includes(place))
    return false
  return fitsWanted(want, {
    from: mail.who,
    address: addressOf(mail),
    to: mail.account,
    subject: mail.subject,
    text: mail.text,
    kind: mail.kind,
    label: mail.label ?? 0,
    unread: mail.unread,
    starred: mail.starred,
    files: mail.files.length > 0,
    at: mail.at,
  })
}

/** Whether a mail belongs in a mailbox, in a folder of yours, or waits for you. */
export function isHere(mail: Mail, box: string) {
  if (box === NEEDS) return taskOf(mail) !== undefined
  const own = settings.get().customs.find(({ name }) => name === box)
  if (own) return fitsCustom(mail, own.want)
  const folder = settings.get().folders.find(({ name }) => name === box)
  return folder ? mail.place === 'folder' && mail.folder === folder.id : isIn(mail, box)
}

/** The number next to a mailbox: what waits there. Of drafts, snoozed mails and what needs you that is all. */
export const waiting = (mails: Mail[], box: string) =>
  mails.filter(
    (mail) =>
      isHere(mail, box) &&
      (box === NEEDS
        ? taskOf(mail) !== 'wait'
        : mail.unread || box === 'Drafts' || box === 'Snoozed'),
  ).length

const TASKS = { answer: 'Waits for you', follow: 'Nobody has answered', wait: 'You’re waiting' }
const ORDER = Object.keys(TASKS)

/** The headline a mail stands below. */
export function headOf(mail: Mail, box: string, sort: Sort, day: (at: number) => string) {
  if (box === NEEDS) return TASKS[taskOf(mail) ?? 'answer']
  if (sort === 'unread') return mail.unread ? 'Unread' : 'Read'
  if (sort === 'starred') return mail.starred ? 'Starred' : 'Everything else'
  if (sort === 'files') return mail.files.length ? 'With files' : 'Without files'
  if (sort === 'sender') return (mail.who[0] ?? '…').toUpperCase()
  return day(mail.at)
}

/** All mails in the order somebody wants. Inside a group the newest is always first. */
export function arrange(mails: Mail[], box: string, sort: Sort) {
  const nth = (mail: Mail) => {
    if (box === NEEDS) return ORDER.indexOf(taskOf(mail) ?? '')
    if (sort === 'unread') return mail.unread ? 0 : 1
    if (sort === 'starred') return mail.starred ? 0 : 1
    if (sort === 'files') return mail.files.length ? 0 : 1
    return 0
  }
  return mails.toSorted(
    (a, b) =>
      nth(a) - nth(b) ||
      (sort === 'sender' && box !== NEEDS ? a.who.localeCompare(b.who) : 0) ||
      (sort === 'oldest' ? a.at - b.at : b.at - a.at),
  )
}

export { eras }
