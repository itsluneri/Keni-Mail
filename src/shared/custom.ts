import { wordsOf } from './rules.ts'
import type { Sorted } from './types.ts'

/** Which mails a mailbox shows that somebody has made. What is left empty doesn't matter. */
export type Wanted = {
  /** All of it has to fit, or one thing is enough. */
  all: boolean
  /** In these a comma means “or”. */
  from: string
  to: string
  words: string
  kinds: Sorted[]
  label: number
  unread: boolean
  starred: boolean
  files: boolean
  /** Whoever or whatever is in here never shows up, whatever else fits. */
  never: string
  where: 'inbox' | 'all'
  /** Only from the last so many days, or 0 for all of them. */
  days: number
}

export type Custom = { id: number; name: string; icon: string; want: Wanted }

export const ANY: Wanted = {
  all: true,
  from: '',
  to: '',
  words: '',
  kinds: [],
  label: 0,
  unread: false,
  starred: false,
  files: false,
  never: '',
  where: 'inbox',
  days: 0,
}

/** Whether it says anything about the mails. Without that it would just be the inbox again. */
export const wantsSomething = (want: Wanted) =>
  [want.from, want.to, want.words].some((one) => wordsOf(one).length > 0) ||
  want.kinds.length > 0 ||
  !!want.label ||
  want.unread ||
  want.starred ||
  want.files

export type Seen = {
  /** Name and address of who it is from. */
  from: string
  address: string
  to: string
  subject: string
  text: string
  kind: Sorted
  label: number
  unread: boolean
  starred: boolean
  files: boolean
  at: number
}

/** “@shop.com” is everybody there and a whole address is only that one. Anything else can be a part of it. */
const isWho = (word: string, name: string, address: string) =>
  word.startsWith('@')
    ? address.endsWith(word)
    : word.includes('@')
      ? address === word
      : `${name} ${address}`.toLowerCase().includes(word)

/** The same as the engine does, for mails that are on the page already. */
export function fitsWanted(want: Wanted, mail: Seen) {
  const address = mail.address.toLowerCase()
  const text = `${mail.subject} ${mail.text}`.toLowerCase()
  if (want.days && mail.at < Date.now() - want.days * 86_400_000) return false
  if (
    wordsOf(want.never).some(
      (word) => isWho(word, mail.from, address) || mail.subject.toLowerCase().includes(word),
    )
  )
    return false
  const checks: boolean[] = []
  const words = (list: string, fits: (word: string) => boolean) => {
    const all = wordsOf(list)
    if (all.length) checks.push(all.some(fits))
  }
  words(want.from, (word) => isWho(word, mail.from, address))
  words(want.to, (word) => mail.to.toLowerCase().includes(word))
  words(want.words, (word) => text.includes(word))
  if (want.kinds.length) checks.push(want.kinds.includes(mail.kind))
  if (want.label) checks.push(mail.label === want.label)
  if (want.unread) checks.push(mail.unread)
  if (want.starred) checks.push(mail.starred)
  if (want.files) checks.push(mail.files)
  return checks.length > 0 && (want.all ? checks.every(Boolean) : checks.some(Boolean))
}
