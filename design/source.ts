import { useEffect } from 'react'
import type { Wanted } from '../src/shared/custom.ts'
import type { Answer } from '../src/shared/invite.ts'
import type {
  Address,
  AiAppInfo,
  Attachment,
  Cloud,
  Discovery,
  Draft,
  DraftFile,
  InviteCard,
  LocalInfo,
  Message,
  Rewrite,
  ServerState,
  Task,
  Thread,
  Verdict,
} from '../src/shared/types.ts'
import type { Mail, Query } from './mails.ts'
import type { Sort } from './sorting.ts'
import { settings } from './settings.ts'
import { store } from './store.ts'

/** What the list should show. */
export type Where = { account: string; box: string; query: Query | undefined; sort: Sort }

/** What the AI can work out about a mail. */
export type Brief = 'sum' | 'todo'

/**
 * Where the mails come from. The look doesn't know: on the design page everything is made up (made.ts), in the
 * app it is the engine (src/live). Changes are made on the page first, so they are there at once, and the source
 * hears about them right after.
 */
export type Source = {
  live: boolean
  /** Comes in a moment after the page has opened, only on the design page. */
  latest?: Mail
  /** The mails to show, in their order. Nothing at all while they are still on their way. */
  rows: (at: Where, mails: Mail[]) => Mail[] | undefined
  /** Somebody looks at something else now, or gets close to the end of it. */
  look?: (at: Where) => void
  more?: () => void
  /** Gets something ready before one goes there. */
  near?: (at: Where) => void
  /** The number next to a mailbox. */
  count: (account: string, box: string, mails: Mail[]) => number
  /** Marks everything there as read. */
  readAll?: (account: string, box: string) => void
  /** Something was changed on the page. */
  changed: (before: Mail[], after: Mail[]) => void
  /** Gets a mail that isn’t here in full yet. Nothing if it can be opened right now. */
  ready: (id: string) => Promise<boolean> | undefined
  /** How many there are, also those that aren't loaded yet. */
  total?: () => number
  /** Deletes for good everything that is in there. */
  empty?: (account: string, box: string) => void

  thread: (mail: Mail) => Thread
  verdict: (mail: Mail) => { verdict: Verdict; why: string[] }
  task: (mail: Mail) => Task | null
  site: (mail: Mail) => string | undefined
  address: (mail: Mail) => string
  /** More from the same sender. */
  others: (mail: Mail, mails: Mail[]) => Mail[]
  /** What a mailbox would show that somebody is making: how many, and the newest of them. */
  peek: (want: Wanted, most?: number) => Promise<{ total: number; mails: Mail[] }>
  /** Everybody who sends newsletters, those who write the most first. */
  newsletters: (account: string) => Promise<Newsletter[]>
  /** Tells one of them to stop. It says by itself what there is still to do, if that isn’t all. */
  leave: (one: Newsletter) => Promise<void>
  /** Who waits for an answer, and what for. */
  waits: () => { mail: Mail; what: string }[]

  /** People one writes with, the last ones first. */
  people: () => Address[]
  find: (words: string) => Address[] | Promise<Address[]>

  /** The whole draft behind one in the list. */
  draft: (mail: Mail) => Draft | undefined
  /** Remembers it. While somebody writes, that can wait for a moment. */
  keep: (draft: Draft, soon?: boolean) => void
  /** Which one is being written right now. */
  editing?: (id: string) => void
  drop: (draft: Draft) => void
  /** Hands it over. `at` is when it leaves, and `as` how it looks until then. */
  send: (draft: Draft, at: number, as: Message) => void
  unsend: (draft: Draft) => void
  /** A file somebody has picked, dropped or pasted. */
  attach: (file: File) => DraftFile | undefined

  suggest: (mail: Mail) => Promise<string>
  brief: (mail: Mail, what: Brief) => Promise<string[]>
  rewrite: (text: string, how: Rewrite) => Promise<string>
  ask: (text: string, about: Mail | undefined) => void
  stop: () => void
  forget: () => void

  /** The pictures inside a mail that are here already, for an answer that quotes it. */
  carried: (message: Message) => Record<string, string>
  /** The pictures that came along inside a mail, by the names it calls them. */
  inline: (message: Message) => Promise<Record<string, string>>
  invite: (message: Message) => InviteCard | null | Promise<InviteCard | null>
  answer: (message: Message, answer: Answer) => Promise<unknown>
  /** Puts an event into the calendar. */
  calendar: (invite: InviteCard) => void
  /** Whether it can be looked at in here. */
  shows: (file: Attachment) => boolean
  /** Where the bytes of a file are. */
  file: (file: Attachment) => string | Promise<string>
  save: (files: Attachment[]) => void
  openFile: (file: Attachment) => void
  /** Pictures that aren't loaded from the web but were put in before. */
  picture?: (address: string) => Promise<string>
  logo: (site: string) => { src: string; tone: string } | undefined

  changelog: () => Promise<string>
  print?: (html: string, title: string) => void
  /** Opens something in the browser. */
  open: (address: string) => void
  own: (mail: Mail) => void
  copy: (text: string) => void
  window?: (what: 'min' | 'max' | 'close') => void
  sync?: (account: string) => void
  /** Whether mail is being fetched for it. */
  syncing?: (account: string) => boolean
  test?: () => void

  /** Everything about accounts that needs a server. Without it, the page only shows how that goes. */
  accounts?: Joining
  /** Takes a license key, or gives it back. */
  license?: (key: string) => Promise<unknown>
  /** Starts the days to try it. */
  trial?: () => Promise<unknown>
  /** Opens where one can pay for more computers for this license. */
  moreComputers?: (count: number) => Promise<void>
  /** A key of a company whose AI answers. An empty one takes it away. */
  key?: (cloud: Cloud, key: string) => Promise<unknown>
  /** Gets a model onto this computer, or stops with that. */
  pull?: (name: string) => void
  /** Copies what one has to paste into another AI app. */
  apps?: (which: 'code' | 'other') => void
  /** Looks which AI apps are on this computer. They land in `aiApps`. */
  lookApps?: () => Promise<unknown>
  /** Lets one of them use the mail, or not any more. */
  connectApp?: (id: string, on: boolean) => Promise<unknown>
  /** The MCP servers: whether one answers, signing in there in the browser, or giving it a key. */
  servers?: {
    check: (id: number) => Promise<ServerState>
    signIn: (id: number) => Promise<ServerState>
    key: (id: number, key: string) => Promise<ServerState>
  }
  answerAsk?: (id: number, yes: boolean) => void
  answerSignIn?: (id: number, yes: boolean | null, hidden: string[]) => void
  /** Does something with the text the mouse is on. */
  text?: (what: 'cut' | 'copy' | 'paste' | 'all' | { word: string }) => void
  update?: () => void
  /** Waits for a phone to read a code, and gives it the accounts once one has said yes. */
  phone?: {
    code: () => Promise<{ link: string; until: number }>
    answer: (yes: boolean) => void
    close: () => void
  }
}

/** What the phone that read the code is doing. */
export const phone = store<{ state: '' | 'asks' | 'left' | 'synced' | 'over'; device: string }>({
  state: '',
  device: '',
})

/** Somebody who sends newsletters. */
export type Newsletter = {
  /** The account they write to. */
  account: string
  who: string
  address: string
  site: string
  /** How many came in the last three months, and how many there are. */
  recent: number
  total: number
  last: number
  left: boolean
}

export type Joining = {
  discover: (address: string, as: string) => Promise<Discovery>
  join: (o: { address: string; name: string; password: string; found: Discovery }) => Promise<void>
  /** Signs in in the browser. */
  oauth: (o: { address: string; name: string; at: 'gmail' | 'outlook' }) => Promise<void>
  /** Whether the ID is there that this one wants from every app. */
  client: (at: 'gmail' | 'outlook') => boolean
  saveClient: (at: 'gmail' | 'outlook', id: string, secret: string) => Promise<void>
  password: (address: string, password: string) => Promise<void>
  /** Whether Cloudflare lets the app in for this domain already, or could do so in the browser. */
  domain: (name: string) => Promise<{ known: boolean; connect: boolean }>
  connect: (domain: string) => Promise<void>
  domainKey: (domain: string, key: string) => Promise<void>
  /** Makes the address. Gives back what there is to know about it. */
  make: (o: { address: string; lands: string; send: boolean }) => Promise<string>
  /** Whether one can write from an address that was made there. */
  sends?: (owner: string, address: string, on: boolean) => Promise<void>
  /** Takes an address away that was made there. Mail to it goes back to whoever wrote it. */
  drop?: (owner: string, address: string) => Promise<void>
  /** Makes it with a mailbox of its own, in the Cloudflare account of the user. `key` says why that takes another
      key, and `note` what doesn't work yet. */
  makeOwn?: (address: string) => Promise<{ key: string; note: string }>
  /** Deletes such a mailbox there, with everything in it. */
  dropOwn?: (address: string) => Promise<void>
}

/** The AI on this computer: whether it can be used, and what is missing. */
export const mind = store<Omit<LocalInfo, 'from' | 'keys'>>({
  state: 'ready',
  model: '',
  models: [],
  part: 0,
  pulling: '',
  fits: '',
  problem: '',
})

const THOUGHT = 'keni thinks'
/** Whether there is a model that can answer inside the app. With AI turned on only for other apps, over MCP, there is
    none, and then nothing in here offers it. Until it is known, it is as it was the last time. */
export function thinks() {
  const { ai, brain, keys } = settings.get()
  const { state } = mind.get()
  if (!ai) return false
  if (state === 'looking') return localStorage.getItem(THOUGHT) === 'yes'
  return brain === 'local' ? state === 'ready' : keys[brain]
}
export function useThinks() {
  settings.use()
  mind.use()
  const now = thinks()
  useEffect(() => {
    if (mind.get().state !== 'looking') localStorage.setItem(THOUGHT, now ? 'yes' : 'no')
  }, [now])
  return now
}

/** The AI apps on this computer that can use Keni Mail. */
export const aiApps = store<{ all: AiAppInfo[] }>({ all: [] })

/** The one that is used. Whoever starts the page puts it in here first. */
export let source = undefined as unknown as Source
export const setSource = (one: Source) => {
  source = one
}
