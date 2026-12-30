export type Sorted = 'important' | 'news' | 'notifications' | 'other'
export type Role = 'inbox' | 'sent' | 'drafts' | 'archive' | 'trash' | 'junk'
export type Address = { name: string; address: string }

/** One account, or 0 for all of them. */
export type Scope = number

export type Account = { id: number; email: string; name: string; signature: string; unread: number }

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

export type View = Role | 'starred' | 'snoozed'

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
  category: Sorted
  role: Role
  snoozed: number
  task: Task | null
  /** A code to sign in with, while it is new. */
  code: string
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
  attachments: Attachment[]
}

export type Thread = {
  id: string
  accountId: number
  subject: string
  starred: boolean
  role: Role
  snoozed: number
  category: Sorted
  task: Task | null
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
}

export type Action =
  'archive' | 'trash' | 'junk' | 'inbox' | 'read' | 'unread' | 'star' | 'unstar' | 'done' | 'undone'

/** Puts things back the way they were. */
export type Undo = () => Promise<void>
