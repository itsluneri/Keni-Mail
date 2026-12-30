import type {
  Account,
  Action,
  Address,
  Counts,
  Draft,
  Found,
  NewAccount,
  Scope,
  Shelves,
  Thread,
  ThreadRow,
  Undo,
  View,
} from './types.ts'

/**
 * Everything the app knows about mail comes through here. The screens never ask who answers,
 * so real mail can take the place of the made-up one without touching them.
 */
export interface MailSource {
  /** True while the mail is made up. */
  readonly demo: boolean
  accounts(): Promise<Account[]>
  /** Finds out where the mail of an address is. */
  discover(email: string): Promise<Found>
  /** Signs in and says which number the account got. */
  addAccount(account: NewAccount): Promise<number>
  editAccount(id: number, patch: Partial<Pick<Account, 'name' | 'signature'>>): Promise<void>
  /** Only from the phone. The mail stays at the provider. */
  removeAccount(id: number): Promise<void>
  list(scope: Scope, view: View): Promise<ThreadRow[]>
  shelves(scope: Scope): Promise<Shelves>
  counts(scope: Scope): Promise<Counts>
  search(scope: Scope, query: string): Promise<ThreadRow[]>
  thread(id: string): Promise<Thread | null>
  /** People you wrote with, for the To field. */
  people(typed: string): Promise<Address[]>
  act(ids: string[], action: Action): Promise<Undo>
  /** 0 brings them back. */
  snooze(ids: string[], until: number): Promise<Undo>
  /** Leaves the newsletter this mail came from. */
  leave(id: string): Promise<void>
  draft(id: string): Promise<Draft | null>
  save(draft: Draft): Promise<void>
  drop(draftId: string): Promise<void>
  send(draft: Draft): Promise<void>
  /** Looks for new mail and says how many came. */
  sync(scope: Scope): Promise<number>
  /** Lets a mail arrive that is there to try things out with. */
  rehearse(): Promise<ThreadRow>
  /** Calls back for every new mail. */
  arrivals(came: (row: ThreadRow) => void): () => void
  /** Calls back whenever something changed. */
  watch(changed: () => void): () => void
}
