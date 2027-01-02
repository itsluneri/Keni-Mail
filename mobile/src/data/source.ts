import type {
  Account,
  Action,
  Address,
  Attachment,
  Counts,
  Draft,
  Found,
  Habits,
  Invitation,
  Lister,
  NewAccount,
  Note,
  Page,
  Scope,
  Shelves,
  Sort,
  Template,
  Thread,
  ThreadRow,
  Undo,
  View,
} from './types.ts'

import type { Custom, Wanted } from './custom.ts'

/** A new mail, or only a few words when many came at once. */
export type Arrival = ThreadRow | { title: string; body: string }

/** What the computer hands over when its code was scanned. */
export type Handover = { accounts: object[]; settings: Record<string, unknown> }

/**
 * Everything the app knows about mail comes through here. The screens never ask who answers.
 */
export interface MailSource {
  accounts(): Promise<Account[]>
  /** Finds out where the mail of an address is. */
  discover(email: string): Promise<Found>
  /** Signs in and says which number the account got. */
  addAccount(account: NewAccount): Promise<number>
  editAccount(id: number, patch: Partial<Pick<Account, 'name' | 'signature'>>): Promise<void>
  /** Only from the phone. The mail stays at the provider. */
  removeAccount(id: number): Promise<void>
  /** The mailboxes somebody made by saying what they want to see. It has to know them before it is asked for one. */
  wants(customs: Custom[]): void
  /** How many mails would be in one like that, and the first few. */
  peek(want: Wanted): Promise<{ total: number; rows: ThreadRow[] }>
  labels(): Promise<{ id: number; name: string }[]>
  /** The newest ones, at most `limit`. */
  list(scope: Scope, view: View, sort: Sort, limit: number): Promise<Page>
  /** Asks the provider for older ones. False when there are none. */
  older(scope: Scope, view: View): Promise<boolean>
  /** Looks at the provider too, for mail that isn’t on the phone. Says how many it found. */
  further(scope: Scope, query: string): Promise<number>
  shelves(scope: Scope): Promise<Shelves>
  counts(scope: Scope): Promise<Counts>
  search(scope: Scope, query: string): Promise<ThreadRow[]>
  thread(id: string): Promise<Thread | null>
  /** A picture from the web as `data:`, or nothing. The mail itself never loads anything. */
  picture(address: string): Promise<string>
  /** Pictures that came along in the mail, by the names it uses for them. */
  inline(messageId: string): Promise<Record<string, string>>
  /** The logo of a site as `data:`, or nothing. */
  logo(site: string): Promise<string>
  /** Gets a file onto the phone and says where it is. */
  file(one: Attachment): Promise<string>
  /** Lets another app show it. */
  open(one: Attachment): Promise<void>
  /** Puts them where somebody wants them. False when they changed their mind. */
  keep(files: Attachment[]): Promise<boolean>
  invitation(messageId: string): Promise<Invitation | null>
  reply(messageId: string, answer: 'yes' | 'maybe' | 'no'): Promise<void>
  /** People you wrote with, for the To field. */
  people(typed: string): Promise<Address[]>
  act(ids: string[], action: Action): Promise<Undo>
  /** Into a mailbox of one’s own. */
  move(ids: string[], box: number): Promise<Undo>
  addBox(accountId: number, name: string): Promise<number>
  renameBox(id: number, name: string): Promise<void>
  /** Its mail goes to the archive. */
  removeBox(id: number): Promise<void>
  /** Where the mail of somebody goes from now on. */
  sortAs(accountId: number, address: string, kind: Sort): Promise<void>
  block(accountId: number, address: string, on: boolean): Promise<void>
  mute(id: string, on: boolean): Promise<void>
  /** Deletes what is in there for good. */
  empty(scope: Scope, view: 'trash' | 'junk'): Promise<void>
  readAll(scope: Scope, view: View, sort: Sort): Promise<void>
  /** 0 brings them back. */
  snooze(ids: string[], until: number): Promise<Undo>
  /** Leaves the newsletter this mail came from. An address to open means that it takes another step. */
  leave(id: string): Promise<string>
  lists(scope: Scope): Promise<Lister[]>
  leaveList(one: Lister): Promise<string>
  templates(): Promise<Template[]>
  habits(): Promise<Habits>
  tuneHabits(patch: Partial<Habits>): Promise<void>
  /** Signs in with another password. */
  renew(id: number, password: string): Promise<void>
  reconnect(id: number): void
  /** Takes over what the computer sent, and says how many accounts are new. */
  adopt(from: Handover): Promise<number>
  /** An answer, ready to be written. */
  answer(thread: Thread, how: 'reply' | 'all' | 'forward' | 'nudge'): Promise<Partial<Draft>>
  draft(id: string): Promise<Draft | null>
  save(draft: Draft): Promise<void>
  drop(draftId: string): Promise<void>
  /** At this moment, or right away. Until then it can be taken back. */
  send(draft: Draft, at?: number): Promise<void>
  unsend(draftId: string): Promise<void>
  /** Looks for new mail and says how many came. */
  sync(scope: Scope): Promise<number>
  /** Calls back when something happened by itself. */
  notes(say: (note: Note) => void): () => void
  /** Calls back for every new mail. */
  arrivals(came: (one: Arrival) => void): () => void
  /** Calls back whenever something changed. */
  watch(changed: () => void): () => void
}
