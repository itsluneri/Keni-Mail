import type { Tint } from '../theme/palette.ts'

export type Sorted = 'important' | 'news' | 'notifications' | 'other'
export type Role = 'inbox' | 'sent' | 'drafts' | 'archive' | 'trash' | 'junk'
export type Address = { name: string; address: string }

/** One account, or 0 for all of them. */
export type Scope = number

/** A mailbox somebody made, as it is at the provider. */
export type OwnBox = { id: number; accountId: number; name: string }
/** A kind of mail somebody made, out of some senders. */
export type OwnKind = `own:${number}`

export type Account = {
  id: number
  email: string
  name: string
  signature: string
  unread: number
  /** `auth` means that the provider doesn’t let us in anymore. */
  state: 'connecting' | 'syncing' | 'ready' | 'offline' | 'auth'
  error: string
  /** Other addresses one can send from. */
  places: string[]
  boxes: OwnBox[]
  kinds: { id: OwnKind; name: string }[]
  blocked: string[]
  /** It signs in on the page of the provider. */
  oauth: boolean
}

export type Security = 'tls' | 'starttls'
export type Server = { host: string; port: number; security: Security }
/** Who an address belongs to, and where its mail is. */
export type Found = { provider: string; imap: Server; smtp: Server }
export type NewAccount = Omit<Found, 'provider'> & {
  provider: string
  email: string
  name: string
  /** Empty for providers that sign in on their own page. */
  password: string
}

export type View = Role | 'starred' | 'snoozed' | `box:${number}` | `want:${number}`
/** Inside the inbox: everything, or only one kind of mail. */
export type Sort = Sorted | OwnKind | 'all'
export type Page = { rows: ThreadRow[]; more: boolean }

/** Whether a mail is what it says it is. */
export type Verdict = 'ok' | 'danger' | 'spam'
export type Label = { name: string; tint: Tint }

/** What is still open in a conversation. */
export type Task = {
  /** They wait for you, nobody answered you, or you wait and it isn’t time yet. */
  kind: 'answer' | 'follow' | 'wait'
  high: boolean
  /** When the last mail came or went. */
  since: number
  /** When an unanswered mail comes back. */
  until: number
  /** The sentence that asks for something. */
  asks: string
}

export type ThreadRow = {
  id: string
  accountId: number
  /** Who it is with. `mine` means you wrote it and this is who gets it. */
  sender: string
  mine: boolean
  address: string
  subject: string
  snippet: string
  date: number
  unread: boolean
  starred: boolean
  files: boolean
  count: number
  category: Sorted | OwnKind
  role: Role
  snoozed: number
  task: Task | null
  /** A code to sign in with, while it is new. */
  code: string
  /** The site of whoever wrote it, for the logo. Empty for people. */
  site: string
  verdict: Verdict
  /** When a draft leaves by itself, or 0. */
  leaves: number
}

/** What is on your plate. `done` is what you finished in the last week. */
export type Shelves = Record<'needs' | 'waits' | 'snoozed' | 'done', ThreadRow[]>

export type Counts = { unread: number; needs: number; drafts: number; junk: number }

export type Attachment = { id: string; name: string; type: string; size: number }

export type Message = {
  id: string
  from: Address
  to: Address[]
  cc: Address[]
  date: number
  mine: boolean
  unread: boolean
  text: string
  /** The same with a look of its own. Empty when there is only text. */
  html: string
  verdict: Verdict
  /** What is wrong with it, in short sentences. */
  why: string[]
  attachments: Attachment[]
  /** False while its text is still on the way. */
  loaded?: boolean
}

export type Thread = {
  id: string
  accountId: number
  subject: string
  starred: boolean
  role: Role
  snoozed: number
  category: Sorted | OwnKind
  label: Label | null
  site: string
  task: Task | null
  /** Answers to it skip the inbox. */
  muted?: boolean
  /** A newsletter you can leave: open, or left already. */
  list: '' | 'on' | 'left'
  messages: Message[]
}

export type DraftFile = { name: string; uri: string; size: number; type: string }

export type Draft = {
  id: string
  accountId: number
  to: Address[]
  cc: Address[]
  bcc: Address[]
  subject: string
  text: string
  /** Goes below the text. Empty when it was left out. */
  signature: string
  /** The mail this one answers or passes on. */
  quote: { from: Address; date: number; text: string } | null
  files: DraftFile[]
  threadId: string
  updated: number
  /** When it leaves by itself. 0 is never. */
  leaves: number
  /** One of the other addresses of the account. */
  place?: string
  /** What the mail engine needs to put it into the right conversation. Nobody else looks into it. */
  base?: object
}

/** Somebody who sends newsletters. */
export type Lister = {
  accountId: number
  address: string
  name: string
  site: string
  /** In the last weeks. */
  recent: number
  last: number
  left: boolean
}

/** An invitation to something, as it stands in a mail. */
export type Invitation = {
  title: string
  place: string
  link: string
  start: number
  end: number
  allDay: boolean
  repeats: string
  gone: boolean
  /** Whether one can say yes or no. */
  asks: boolean
  answer: 'yes' | 'maybe' | 'no' | ''
}

export type Template = { id: number; name: string; subject: string; text: string }

/** What the mail engine does by itself. */
export type Habits = { spam: 'move' | 'warn' | 'off'; followDays: number; parcels: boolean }

/** Something that happened by itself, or that didn’t work. */
export type Note = { text: string; undo?: () => void }

export type Action =
  | 'archive'
  | 'trash'
  | 'junk'
  | 'inbox'
  | 'read'
  | 'unread'
  | 'star'
  | 'unstar'
  | 'done'
  | 'undone'
  | 'trust'

/** Puts things back the way they were. */
export type Undo = () => Promise<void>
