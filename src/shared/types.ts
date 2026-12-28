export type ProviderId =
  | 'gmail'
  | 'outlook'
  | 'ionos'
  | 'icloud'
  | 'yahoo'
  | 'fastmail'
  | 'zoho'
  | 'gmx'
  | 'webde'
  | 'proton'
  | 'resend'
  | 'custom'

export type Preferred = 'proton' | 'resend' | 'spacemail'

export type DomainInfo = {
  domain: string
  there: boolean
  host: string
  hostUrl: string
  mail: string
  forwards: boolean
  as: Preferred | ''
}

export type Security = 'tls' | 'starttls' | 'none'
export type Server = { host: string; port: number; security: Security }
export type Sorted = 'important' | 'news' | 'notifications' | 'other'
export type Own = `own:${number}`
export type Category = Sorted | Own
export type Group = { id: number; name: string; senders: Address[] }
export type Role = 'inbox' | 'sent' | 'drafts' | 'archive' | 'trash' | 'junk'
export type Address = { name: string; address: string }
export type Verdict = 'ok' | 'maybe' | 'danger' | 'spam'

export type View =
  | { kind: 'category'; category: Category }
  | { kind: 'role'; role: Role }
  | { kind: 'folder'; id: number }
  | { kind: 'starred' }
  | { kind: 'snoozed' }
  | { kind: 'lists' }
  | { kind: 'search'; query: string }

export type SyncState = 'connecting' | 'syncing' | 'ready' | 'offline' | 'auth'

export type Color = 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink' | ''
export type FolderKey = `f:${number}:${string}`
export type Folder = {
  id: number
  name: string
  path: string
  role: Role | null
  color: Color
  icon: string
}

export type Account = {
  id: number
  email: string
  name: string
  provider: ProviderId
  auth: 'password' | 'oauth'
  signature: string
  imap: Server
  smtp: Server
  username: string
  state: SyncState
  error: string
  unread: number
  folders: Folder[]
  groups: Group[]
  fresh: boolean
}

export type Counts = Record<Sorted, number> & { [own: Own]: number } & {
  [folder: FolderKey]: number
} & {
  inbox: number
  spam: number
  unread: Record<string, number>
}

export type Sort = 'newest' | 'oldest' | 'unread' | 'starred' | 'files' | 'sender' | 'subject'

export type ThreadRow = {
  id: string
  accountId: number
  sender: string
  address: string
  subject: string
  snippet: string
  date: number
  unread: boolean
  starred: boolean
  attachments: boolean
  count: number
  category: Category
  folder: number
  snoozed: number
  logo: string
  verdict: Verdict
  mine: boolean
  list: boolean
}

export type Subscription = {
  accountId: number
  address: string
  name: string
  logo: string
  recent: number
  total: number
  last: number
  left: number
}

export type ListTarget = { accountId: number; address: string; messageId: number }
export type LeaveResult = {
  sent: number
  manual: ListTarget[]
  failed: ListTarget[]
  skipped: number
}
export type Leaving = { how: 'done' | 'mail' | 'page'; url: string }

export type ThreadPage = { rows: ThreadRow[]; total: number; more: boolean }

export type Attachment = {
  id: number
  name: string
  type: string
  size: number
  cid: string
  inline: boolean
}

export type Message = {
  id: number
  messageId: string
  references: string
  subject: string
  from: Address
  to: Address[]
  cc: Address[]
  replyTo: Address[]
  date: number
  mine: boolean
  known: boolean
  unread: boolean
  starred: boolean
  loaded: boolean
  html: string
  text: string
  snippet: string
  attachments: Attachment[]
  unsubscribe: string
  left: number
  images: boolean
  draft: boolean
  logo: string
  verdict: Verdict
  why: string[]
  sensitive: string
}

export type Thread = {
  id: string
  accountId: number
  subject: string
  starred: boolean
  role: Role | null
  folder: number
  snoozed: number
  category: Category
  messages: Message[]
}

export type DraftFile = { name: string; path: string; size: number }

export type Original = {
  from: Address
  date: number
  logo: string
  snippet: string
  images: boolean
}

export type Draft = {
  id: string
  accountId: number
  to: Address[]
  cc: Address[]
  bcc: Address[]
  subject: string
  html: string
  quote: string
  original?: Original
  files: DraftFile[]
  inReplyTo: string
  references: string
  threadId: string
  serverId: number
  state: 'draft' | 'scheduled' | 'sending' | 'failed'
  sendAt: number
  updated: number
  error: string
}

export type Action =
  | 'archive'
  | 'trash'
  | 'junk'
  | 'inbox'
  | 'read'
  | 'unread'
  | 'star'
  | 'unstar'
  | 'delete'
  | `folder:${number}`

export type Undo = {
  id: number
  folder: number | null
  seen: number
  starred: number
}[]

export type Ability = 'read' | 'sort' | 'write' | 'send' | 'delete' | 'files' | 'setup'
export type Allow = 'off' | 'ask' | 'on'

export type Ask = {
  id: number
  app: string
  ability: Ability
  title: string
  lines: string[]
  text: string
  yes: string
  draftId: string
}

export type AiInfo = {
  apps: string[]
  command: string
  desktop: 'missing' | 'no' | 'yes'
  problem: string
}

export type Settings = {
  theme: 'system' | 'light' | 'dark'
  images: 'ask' | 'always'
  notify: 'important' | 'all' | 'none' | 'some'
  notifyFor: string[]
  spam: 'move' | 'warn' | 'off'
  logos: boolean
  layout: 'top' | 'side'
  foldersOpen: boolean
  account: number
  sort: Sort
  preview: 'off' | 'short' | 'long'
  headings: boolean
  numbers: 'few' | 'all' | 'off'
  tabs: 'names' | 'both' | 'icons'
  icons: Record<string, string>
  banners: 'system' | 'own'
  cards: boolean
  sound: boolean
  boxes: string[]
  hidden: string[]
  senders: 'name' | 'address'
  undoSeconds: number
  googleClientId: string
  googleClientSecret: string
  microsoftClientId: string
  ai: boolean
  aiMay: Record<Ability, Allow>
  aiHidden: number[]
}

export type Discovery = {
  provider: ProviderId
  label: string
  auth: 'password' | 'oauth'
  imap: Server
  smtp: Server
  username: string
  source: 'known' | 'mx' | 'autoconfig' | 'guess' | 'none'
  help: string
  helpUrl: string
}

export type NewAccount = {
  email: string
  name: string
  provider: ProviderId
  username: string
  password: string
  imap: Server
  smtp: Server
}

export type EngineEvent =
  | { type: 'changed'; accountId: number }
  | { type: 'accounts' }
  | {
      type: 'notify'
      accountId: number
      threadId: string
      title: string
      body: string
      snippet: string
      logo: string
      quiet: boolean
      own: boolean
    }
  | { type: 'badge'; count: number }
  | { type: 'sent'; draftId: string; ok: boolean; error: string }
  | { type: 'settings' }
  | { type: 'license' }
  | { type: 'apps' }
  | { type: 'asks'; fresh: Ask | null }
  | { type: 'did'; text: string; undo: number; draftId: string; wait: number }

export type License = {
  state: 'none' | 'active' | 'ended'
  needed: boolean
  key: string
  since: number
  used: number
  limit: number
}

export type EngineApi = {
  license(): License
  activateLicense(key: string): Promise<License>
  removeLicense(): Promise<License>
  accounts(): Account[]
  discover(email: string, as?: Preferred): Promise<Discovery>
  domain(name: string): Promise<DomainInfo>
  addAccount(input: NewAccount): Promise<number>
  addOAuth(input: { email: string; name: string; provider: 'gmail' | 'outlook' }): Promise<number>
  updateAccount(id: number, patch: { name?: string; signature?: string }): void
  updatePassword(id: number, password: string): Promise<void>
  reconnect(id: number): void
  moveAccount(id: number, to: number): void
  removeAccount(id: number): Promise<void>
  counts(accountId: number): Counts
  threads(accountId: number, view: View, limit: number, sort?: Sort): ThreadPage
  older(accountId: number, view: View): Promise<boolean>
  searchServer(accountId: number, query: string): Promise<number>
  thread(accountId: number, threadId: string): Thread | null
  inline(messageId: number): Promise<Record<string, string>>
  act(threadIds: string[], action: Action): Undo
  undo(token: Undo): void
  snooze(threadIds: string[], until: number): void
  categorize(accountId: number, address: string, category: Category | null): void
  subscriptions(accountId: number): Subscription[]
  listsToLeave(threadIds: string[]): ListTarget[]
  leaveLists(lists: ListTarget[]): Promise<LeaveResult>
  leaveList(accountId: number, address: string, messageId?: number): Promise<Leaving>
  markLeft(accountId: number, address: string): void
  addFolder(accountId: number, name: string, color?: Color, icon?: string): Promise<number>
  changeFolder(id: number, patch: { name?: string; color?: Color; icon?: string }): Promise<void>
  removeFolder(id: number): Promise<void>
  addGroup(accountId: number, name: string, addresses: string[]): number
  renameGroup(id: number, name: string): void
  removeGroup(id: number): void
  trustImages(accountId: number, address: string): void
  trustSender(accountId: number, threadId: string): void
  logo(site: string): Promise<string>
  openAttachment(id: number): Promise<void>
  saveAttachment(id: number, dir: string): Promise<string>
  drafts(accountId: number): Draft[]
  draft(id: string): Draft | null
  saveDraft(draft: Draft): void
  deleteDraft(id: string): void
  send(id: string, at: number): void
  unsend(id: string): Draft | null
  contacts(accountId: number, query: string, everyone?: boolean): Address[]
  settings(): Settings
  setSettings(patch: Partial<Settings>): Settings
  sync(accountId: number): void
  ai(): Promise<AiInfo>
  connectDesktop(on: boolean): Promise<void>
  asks(): Ask[]
  answerAsk(id: number, yes: boolean): void
  undoAi(key: number): void
  editing(draftId: string): void
}

export type EngineMethod = keyof EngineApi

export type Request = { id: number; method: EngineMethod; args: unknown[] }
export type Response =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string }
  | { event: EngineEvent }
