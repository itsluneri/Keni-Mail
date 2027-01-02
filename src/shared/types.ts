import type { Away } from './away.ts'
import type { Wanted } from './custom.ts'
import type { Facts, Warning } from './health.ts'
import type { Answer, Invite } from './invite.ts'
import type { Rule } from './rules.ts'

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
  | 'cloudflare'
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
  | { kind: 'needs' }
  | { kind: 'label'; id: number }
  | { kind: 'search'; query: string }
  | { kind: 'custom'; want: Wanted }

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

/** Another address of an account. Some come from Cloudflare, which may only receive for them. */
export type Alias = Address & {
  by?: 'cloudflare' | 'nobody'
  /** Its own signature. Without one it has the one of the account. */
  signature?: string
  /** It gets no mail right now, because the user turned that off. */
  off?: boolean
  /** It also gets the mail to every other name at its domain. */
  all?: boolean
  /** Where its mail lands soon, once the user has said yes in a mail from Cloudflare. */
  moving?: string
  health?: Facts & { warnings: Warning[]; asks: boolean }
  /** Only filled in for the ones from Cloudflare, because they show up like an account. */
  unread?: number
}

export type AddressPatch = Partial<Pick<Alias, 'name' | 'signature' | 'off' | 'all'>>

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
  blocked: Address[]
  /** Other addresses this account may send from. */
  aliases: Alias[]
  /** Addresses that start once the user has said yes in a mail from Cloudflare. */
  waiting: string[]
  away: Away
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
  /** The names of its files, a few at most. */
  files: string[]
  /** Whom the newest one went to. */
  to: string
  /** Where the newest one is. Nothing for a folder of your own. */
  role: Role | null
  count: number
  category: Category
  folder: number
  snoozed: number
  logo: string
  verdict: Verdict
  mine: boolean
  list: boolean
  label: number
  task: Task | null
}

/** What is still open in a conversation. */
export type Task = {
  /** They wait for you, nobody answered you, or you wait and it isn't time yet. */
  kind: 'answer' | 'follow' | 'wait'
  high: boolean
  /** When the last mail came or went. */
  since: number
  /** When an unanswered mail comes back. */
  until: number
  /** One short line from the AI, if it is on. */
  why: string
}

/** What is on your plate, for the sidebar. `done` is what you finished in the last week. */
export type Shelves = {
  needs: ThreadRow[]
  waits: ThreadRow[]
  snoozed: ThreadRow[]
  done: ThreadRow[]
}

export type Label = {
  id: number
  /** Set for the ones that come with the app. */
  kind: string
  name: string
  color: Color
  /** In place of the dot. */
  icon?: string
  about: string
  on: boolean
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
/** `write` is a mail for you to look at and send. */
export type Leaving = { how: 'done' | 'mail' | 'page' | 'write'; url: string }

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
  label: number
  muted: boolean
  task: Task | null
  /** A ready reminder, when nobody answered. */
  nudge: string
  messages: Message[]
}

export type DraftFile = { name: string; path: string; size: number }

export type Original = {
  from: Address
  date: number
  logo: string
  snippet: string
  images: boolean
  /** Spam or a scam: no pictures, and links ask first. */
  wary?: boolean
}

/** `{name}` in it becomes the first name of who you write to. */
export type Template = { id: number; name: string; subject: string; html: string }

export type Draft = {
  id: string
  accountId: number
  /** One of the other addresses of the account. */
  from?: Address | undefined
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
  done?: number
  /** Which mail it was. The server can give it another row while it moves. */
  mail?: string
  account?: number
}[]

/** One part of a list that has no end yet: what comes after a certain conversation, and maybe only what is unread. */
export type Part = { unread?: boolean; after?: { at: number; id: string } | undefined }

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

/** An invitation as it is shown in a mail. `fileId` is the calendar file it came from. */
export type InviteCard = Invite & { answer: Answer | ''; fileId: number }

/** An AI app that waits on the sign-in page. */
export type SignIn = { id: number; app: string }

/** What the user said about an AI app. `hidden` are accounts only this app can’t see. */
export type AiApp = { ok: boolean; hidden: number[] }

export type AiInfo = {
  apps: string[]
  command: string
  args: string[]
  desktop: 'missing' | 'no' | 'yes'
  problem: string
}

/** Another AI app: whether it is on this computer, whether it knows Keni Mail, and whether it uses it right now. */
export type AiAppInfo = {
  id: string
  name: string
  state: 'missing' | 'no' | 'yes'
  live: boolean
}

/** A company whose AI answers, with a key of the user’s own. */
export type Cloud = 'claude' | 'openai'

/** The AI that answers inside the app. Everything about downloads is for the one on this computer. */
export type LocalInfo = {
  state: 'off' | 'looking' | 'missing' | 'empty' | 'loading' | 'keyless' | 'ready'
  from: 'local' | Cloud
  /** The companies there is a key for. The keys themselves never leave the engine. */
  keys: Cloud[]
  model: string
  models: { name: string; size: number }[]
  part: number
  pulling: string
  fits: string
  problem: string
}

export type ChatLine = {
  id: number
  mine: boolean
  text: string
  mails: { id: string; subject: string; from: string }[]
  draftId: string
  failed?: string
}

export type Chat = { lines: ChatLine[]; doing: string; busy: boolean }

export type Rewrite = 'fix' | 'short' | 'kind' | 'formal'

export type Settings = {
  theme: 'system' | 'light' | 'dark'
  images: 'ask' | 'always'
  notify: 'important' | 'all' | 'none' | 'some'
  notifyFor: string[]
  spam: 'move' | 'warn' | 'off'
  logos: boolean
  layout: 'top' | 'side'
  /** Shows what needs you on the left, in both layouts. */
  needsSide: boolean
  foldersOpen: boolean
  beside: 'hover' | 'open'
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
  /** Whose mail makes a sound: addresses, whole domains like “@shop.com”, or one of your own. */
  soundFor: { how: 'all' | 'only' | 'except'; who: string[] }
  boxes: string[]
  hidden: string[]
  senders: 'name' | 'address'
  undoSeconds: number
  googleClientId: string
  googleClientSecret: string
  microsoftClientId: string
  followDays: number
  parcels: boolean
  ai: boolean
  aiMay: Record<Ability, Allow>
  aiHidden: number[]
  aiApps: Record<string, AiApp>
  aiFrom: 'local' | Cloud
  aiModel: string
  aiCloud: Record<Cloud, string>
  aiAhead: boolean
  /** The same for an AI at a company, where every new mail would be sent there and cost money. */
  aiAheadCloud: boolean
  aiSide: boolean
  /** What the AI in the app may use besides your mail. */
  aiServers: AiServer[]
  /** How the page looks and which keys do what. Only the page itself knows what is in there. */
  look: Record<string, unknown>
}

/** An MCP server: an address on the web, or a program on this computer. */
export type AiServer = { id: number; name: string; at: string; on: boolean }
/** Whether it answers, how many tools it has, and what is wrong. */
export type ServerState = { state: 'ready' | 'signin' | 'failed'; tools: number; why: string }

export type Discovery = {
  provider: ProviderId
  label: string
  auth: 'password' | 'oauth'
  imap: Server
  smtp: Server
  username: string
  source: 'known' | 'mx' | 'autoconfig' | 'guess' | 'none'
  /** The domain is at Cloudflare and no mailbox was found, so Keni Mail can make the address. */
  cloud?: true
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
  | {
      type: 'sent'
      draftId: string
      ok: boolean
      error: string
      /** Sent, but there is something to know about it. */
      note?: string
      /** Not sent yet. Keni Mail tries again by itself then. */
      later?: number
    }
  | { type: 'settings' }
  | { type: 'labels' }
  | { type: 'rules' }
  | { type: 'templates' }
  | { type: 'license' }
  /** A phone has read the code. It gets nothing before the user says yes. */
  | { type: 'phone'; state: 'asks' | 'left' | 'synced' | 'over'; device: string }
  | { type: 'apps' }
  | { type: 'local'; info: LocalInfo }
  | { type: 'chat'; chat: Chat }
  | { type: 'asks'; fresh: Ask | null }
  | { type: 'signins'; fresh: SignIn | null }
  | { type: 'did'; text: string; undo: number; draftId: string; wait: number }

export type License = {
  /** `over` is a trial that has run out. */
  state: 'none' | 'trial' | 'over' | 'active' | 'ended'
  needed: boolean
  key: string
  since: number
  used: number
  limit: number
  /** When the trial is over. */
  ends?: number
}

/** An address at Cloudflare. Its mail goes to the account. */
export type NewAddress = { address: string; name?: string; accountId: number; send: boolean }
/** `note` says what didn’t work, although the address is there. */
export type Made = { state: 'ready' | 'confirm'; note: string }

export type AccountPatch = {
  name?: string
  signature?: string
  aliases?: Alias[]
  away?: Away
}

export type EngineApi = {
  license(): License
  activateLicense(key: string): Promise<License>
  /** Everything works for a few days, once on each computer. */
  startTrial(): License
  removeLicense(): Promise<License>
  /** Where one can pay for more computers for the key that is used here. */
  buyComputers(count: number): Promise<string>
  accounts(): Account[]
  discover(email: string, as?: Preferred): Promise<Discovery>
  domain(name: string): Promise<DomainInfo>
  /** Whether Keni Mail is in already for this domain, and whether it can sign in without a key. */
  cloudflare(domain: string): Promise<{ known: boolean; connect: boolean }>
  cloudflareKey(domain: string, key: string): Promise<void>
  /** Signs in at Cloudflare in the browser. */
  cloudflareConnect(domain: string): Promise<void>
  makeAddress(input: NewAddress): Promise<Made>
  /** Makes it with a mailbox of its own, in the Cloudflare account of the user. `key` means that takes another key. */
  makeMailbox(address: string): Promise<{ state: 'ready' | 'key'; note: string }>
  /** Deletes such a mailbox at Cloudflare, with everything in it. */
  dropMailbox(accountId: number): Promise<void>
  /** Mail to it bounces from then on. */
  dropAddress(accountId: number, address: string): Promise<void>
  sendFrom(accountId: number, address: string, on: boolean): Promise<void>
  tuneAddress(accountId: number, address: string, patch: AddressPatch): Promise<void>
  /** Lets its mail land in another account. */
  moveAddress(accountId: number, address: string, to: number): Promise<Made>
  /** Sets it up at Cloudflare again, the way Keni Mail knows it. */
  repairAddress(accountId: number, address: string): Promise<Made>
  /** Asks Cloudflare and the domain’s registry how it is doing. */
  checkAddress(address: string): Promise<void>
  hushWarning(id: string): void
  /** Waits for a phone in the same network. What it says goes into a code, and `until` is when that stops. */
  phoneCode(): Promise<{ link: string; until: number }>
  /** Whether the phone that asks gets the accounts, with their sign-ins, and the settings. */
  answerPhone(yes: boolean): void
  closePhone(): void
  addAccount(input: NewAccount): Promise<number>
  addOAuth(input: { email: string; name: string; provider: 'gmail' | 'outlook' }): Promise<number>
  updateAccount(id: number, patch: AccountPatch): void
  updatePassword(id: number, password: string): Promise<void>
  reconnect(id: number): void
  moveAccount(id: number, to: number): void
  removeAccount(id: number): Promise<void>
  /** `only` is one other address of the account. Then it’s just the mail to and from there. */
  counts(accountId: number, only?: string): Counts
  /** How many conversations with unread mail are in there. */
  unreadIn(accountId: number, view: View, only?: string): number
  threads(
    accountId: number,
    view: View,
    limit: number,
    sort?: Sort,
    only?: string,
    part?: Part,
  ): ThreadPage & { waiting: boolean }
  older(accountId: number, view: View): Promise<boolean>
  searchServer(accountId: number, query: string): Promise<number>
  thread(accountId: number, threadId: string): Thread | null
  inline(messageId: number): Promise<Record<string, string>>
  act(threadIds: string[], action: Action): Undo
  /** Gives back how many mails couldn’t be found any more. */
  undo(token: Undo): number
  snooze(threadIds: string[], until: number): Undo
  categorize(accountId: number, address: string, category: Category | null): void
  subscriptions(accountId: number): Subscription[]
  listsToLeave(threadIds: string[]): ListTarget[]
  leaveLists(lists: ListTarget[]): Promise<LeaveResult>
  labels(): Label[]
  saveLabel(label: Omit<Label, 'id' | 'kind'> & { id?: number }): number
  removeLabel(id: number): void
  setLabel(threadIds: string[], label: number): void
  finish(threadIds: string[]): Undo
  /** Answers skip the inbox from now on. */
  mute(threadIds: string[], on: boolean): void
  block(accountId: number, address: string, on: boolean): void
  rules(): Rule[]
  saveRule(rule: Rule): number
  removeRule(id: number): void
  /** Uses a rule on the mail that’s in the inbox already, and says how many mails it changed. */
  runRule(id: number): number
  templates(): Template[]
  /** Without an `id` it’s new, unless one has that name already. */
  saveTemplate(template: Omit<Template, 'id'> & { id?: number }): number
  removeTemplate(id: number): void
  /** Marks everything in a mailbox as read, and says how many conversations that were. */
  readAll(accountId: number, view: View, only?: string): number
  /** Deletes everything in Trash or Spam for good. */
  empty(accountId: number, role: 'trash' | 'junk'): Promise<number>
  expect(threadId: string, until: number): void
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
  invite(messageId: number): Promise<InviteCard | null>
  answerInvite(messageId: number, answer: Answer): Promise<void>
  /** Text comes as text, everything else as bytes. */
  preview(id: number): Promise<{ data: Uint8Array<ArrayBuffer> | null; text: string; cut: boolean }>
  saveAttachment(id: number, dir: string): Promise<string>
  drafts(accountId: number): Draft[]
  draft(id: string): Draft | null
  saveDraft(draft: Draft): void
  /** `serverId` is the copy another device made. It goes to Trash. */
  deleteDraft(id: string, serverId?: number): void
  /** Reads a draft from another device in full. `bcc` is null when the server didn’t say. */
  serverDraft(
    accountId: number,
    threadId: string,
  ): Promise<{ message: Message; bcc: Address[] | null } | null>
  send(id: string, at: number): void
  unsend(id: string): Draft | null
  contacts(accountId: number, query: string, everyone?: boolean): Address[]
  settings(): Settings
  setSettings(patch: Partial<Settings>): Settings
  sync(accountId: number): void
  ai(): Promise<AiInfo>
  connectDesktop(on: boolean): Promise<void>
  /** The AI apps on this computer that can use Keni Mail. */
  aiApps(): Promise<AiAppInfo[]>
  connectApp(id: string, on: boolean): Promise<void>
  asks(): Ask[]
  answerAsk(id: number, yes: boolean): void
  signIns(): SignIn[]
  /** `yes` is null when the page was only closed. */
  answerSignIn(id: number, yes: boolean | null, hidden?: number[]): void
  askSignIn(app: string): void
  signOut(app: string): void
  undoAi(key: number): void
  editing(draftId: string): void
  shelves(accountId: number, only?: string): Shelves
  reopen(threadIds: string[]): void
  local(): Promise<LocalInfo>
  pullModel(name: string): Promise<void>
  stopPull(): void
  saveKey(cloud: Cloud, key: string): Promise<void>
  removeKey(cloud: Cloud): Promise<void>
  chat(): Chat
  say(text: string, threadId: string): void
  stopChat(): void
  clearChat(): void
  suggest(threadId: string): Promise<string>
  rewrite(text: string, how: Rewrite): Promise<string>
  /** What is in a conversation in a few lines, or what the user has to do. */
  brief(threadId: string, what: 'sum' | 'todo'): Promise<string[]>
  /** Tries whether an MCP server answers. */
  checkServer(id: number): Promise<ServerState>
  /** Signs in at it in the browser. */
  signInServer(id: number): Promise<ServerState>
  /** For the ones that want a key. An empty one takes it away. */
  keyServer(id: number, key: string): Promise<ServerState>
  /** The page with everything that is new. */
  changelog(): Promise<string>
}

export type EngineMethod = keyof EngineApi

export type Request = { id: number; method: EngineMethod; args: unknown[] }
export type Response =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string }
  | { event: EngineEvent }
