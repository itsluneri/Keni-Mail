import type { Message, Task, Verdict } from '../src/shared/types.ts'
import { source } from './source.ts'
import { store } from './store.ts'

/** A mail as the list shows it. */
export type Mail = {
  id: string
  /** The account it came to. */
  account: string
  /** Who it is from. For sent mails and drafts, who it goes to. */
  who: string
  subject: string
  text: string
  at: number
  kind: 'important' | 'news' | 'notifications' | 'other'
  place: 'inbox' | 'sent' | 'drafts' | 'snoozed' | 'archive' | 'folder' | 'spam' | 'trash'
  unread: boolean
  starred: boolean
  /** How many mails are in the conversation. */
  count: number
  files: string[]
  /** Bigger than 5 MB. */
  big: boolean
  /** Comes back then. */
  until?: number
  /** Where it really came from, when that isn't the usual address of this name. */
  from?: string
  /** Somebody has said that it is fine. */
  trusted?: boolean
  /** Its pictures may be loaded. */
  pictures?: boolean
  /** The label that was chosen by hand, 0 for none. */
  label?: number
  /** Nothing is left to do here. */
  done?: boolean
  /** New answers skip the inbox. */
  muted?: boolean
  /** When its sender was told to stop. */
  left?: number
  /** Comes back then if nobody has answered. -1 is never. */
  waits?: number
  /** The folder of yours it is in. */
  folder?: number
  /** For a draft: the mail it answers. */
  answers?: string
  /** What you have written back on this page. */
  said?: Message[]
  /** From here on it is only there for a real mail. The address it came from. */
  address?: string
  /** The site whose logo it gets, or an empty text for none. */
  logo?: string
  verdict?: Verdict
  /** What is still open in it. */
  task?: Task | null
  /** The conversation and the account it belongs to in the engine. */
  thread?: string
  accountId?: number
  /** A draft that leaves by itself then. */
  leaves?: number
}

/** All mails the page knows right now. */
export const post = store<{ all: Mail[] }>({ all: [] })

/** Changes some of them on the page, and tells whoever they come from. */
export function change(next: Mail[]) {
  const { all } = post.get()
  post.save({ all: next })
  source.changed(all, next)
}

/** Every mailbox shows a part of them. */
export function isIn(mail: Mail, box: string) {
  const { place, kind } = mail
  if (box === 'Inbox') return place === 'inbox'
  if (box === 'Starred') return mail.starred && place !== 'trash' && place !== 'spam'
  if (box === 'Newsletters') return kind === 'news' && place !== 'trash' && place !== 'spam'
  const name = box.toLowerCase()
  return place === name || (place === 'inbox' && kind === name)
}

/** Mails that are somewhere else already go back to the inbox instead. */
export const putAway = (mails: Mail[]) =>
  mails.every(({ place }) => ['inbox', 'sent', 'folder'].includes(place)) ? 'archive' : 'inbox'

const midnight = (days: number, months = 0, years = 0) => {
  const day = new Date()
  return new Date(day.getFullYear() - years, day.getMonth() - months, day.getDate() - days)
}

export const DAYS: Record<string, Date> = {
  today: midnight(0),
  yesterday: midnight(1),
  'a week ago': midnight(7),
  'a month ago': midnight(0, 1),
  'a year ago': midnight(0, 0, 1),
}

/** What stands in the search: words, and tags like `from:` with their value. */
export type Query = { text: string; tags: { word: string; value?: string }[] }

/** The site whose logo a mail gets. Whoever isn’t safe gets none. */
export const siteOf = (mail: Mail) => source.site(mail)
