import type { Custom } from '../src/shared/custom.ts'
import type { Alias, Color, Label, SyncState } from '../src/shared/types.ts'
import { store } from './store.ts'

/** One of your accounts. */
export type Owner = {
  /** From here to `error` only a real account has it. */
  id?: number
  aliases?: Alias[]
  provider?: string
  /** How it gets on with its server, and what is wrong. */
  state?: SyncState
  error?: string
  address: string
  /** Shown on mail that goes out. */
  name: string
  signature: string
  /** More addresses whose mail lands here. */
  others: string[]
  /** Answers for you while you are away. Without a last day it does so until you turn it off. */
  away: { on: boolean; text: string; until: string }
}

export type Folder = { id: number; name: string; color: Color }

/** What happens with new mail that fits. */
export type Rule = {
  id: number
  on: boolean
  from: string
  subject: string
  /** A mailbox or a folder. Without one it stays where it is. */
  to: string
  label: number
  star: boolean
  read: boolean
}

export type Template = { id: number; name: string; text: string }

/** Who answers: a model on this computer, or a company one has a key for. */
export type Brain = 'local' | 'claude' | 'openai'
export type Allow = 'off' | 'ask' | 'on'
export type Ability = 'read' | 'sort' | 'write' | 'send' | 'delete'

export const owner = (address: string, name = '', signature = ''): Owner => ({
  address,
  name,
  signature,
  others: [],
  away: {
    on: false,
    text: 'Hi,\n\nI’m away right now. I’ll answer when I’m back.',
    until: '',
  },
})

const label = (id: number, kind: string, name: string, color: Color): Label => ({
  id,
  kind,
  name,
  color,
  about: '',
  on: true,
})

/** Something the AI may use besides your mail, over MCP: an address on the web or a program on this computer. */
export type Server = { id: number; name: string; at: string; on: boolean }

export type Settings = {
  /** Light, dark, or whatever the computer does. */
  theme: 'system' | 'light' | 'dark'
  servers: Server[]
  /** The mailboxes stand on top or on the side. */
  layout: 'top' | 'side'
  /** The mailboxes that stand there, in their order. All others are in the menu behind the dots. */
  row: string[]
  /** The mailboxes somebody has made, with the mails they want in there. */
  customs: Custom[]
  /** Email links on web pages open here. */
  links: boolean | null
  /** Goes on when its window is closed. For these three, nothing means that the system decides. */
  stay: boolean | null
  start: boolean | null
  license: string
  /** On how many computers it is used. */
  seats: string
  owners: Owner[]
  /** The icon of an account by its address. Compact, only the icon stands on top. */
  accountIcons: Record<string, { icon: string; compact: boolean }>
  pictures: boolean
  /** For so many seconds a mail can be taken back. */
  undo: 0 | 6 | 15 | 30
  /** After so many days without an answer your mail comes back. */
  follow: 0 | 2 | 3 | 7
  spam: 'move' | 'warn' | 'off'
  /** From here on it is about what one sees. All of it can be left out. */
  logos: boolean
  headings: boolean
  preview: 'off' | 'short' | 'long'
  senders: 'name' | 'address'
  attached: boolean
  numbers: 'off' | 'few' | 'all'
  /** The accounts stand on top of the page. */
  top: boolean
  /** Below a mail stand more from the same sender. */
  related: boolean
  /** Keys that aren’t the usual ones, see keymap.ts. */
  keymap: Record<string, string>
  labels: Label[]
  folders: Folder[]
  rules: Rule[]
  blocked: string[]
  templates: Template[]
  notify: 'important' | 'all' | 'none'
  sound: boolean
  /** Whose mail makes it: everybody’s, only theirs, or everybody’s but theirs. */
  loud: { how: 'all' | 'only' | 'except'; who: string[] }
  ai: boolean
  brain: Brain
  model: Record<Brain, string>
  /** Whether there is a key for them. The key itself is never kept on this page. */
  keys: { claude: boolean; openai: boolean }
  /** New mail gets a priority and a label from the AI. */
  sorts: boolean
  may: Record<Ability, Allow>
  /** The last update one has read about. */
  news: string
}

/** Until now only this page remembered them. */
function rowBefore() {
  try {
    const names: unknown = JSON.parse(localStorage.getItem('keni mailboxes') ?? '')
    if (Array.isArray(names) && names.length && new Set(names).size === names.length)
      return names as string[]
  } catch {
    // Nothing remembered yet.
  }
  return ['Inbox', 'Important', 'News', 'Notifications', 'Other', 'Sent']
}

const FIRST: Settings = {
  theme: 'system',
  servers: [],
  layout: 'top',
  row: rowBefore(),
  customs: [],
  links: true,
  stay: true,
  start: false,
  license: '',
  seats: '1 of 2 computers',
  owners: [owner('hi@keni.app', 'Keni', 'Keni\nkeni.app'), owner('me@yourname.com')],
  accountIcons: {},
  pictures: true,
  undo: 6,
  follow: 3,
  spam: 'move',
  logos: true,
  headings: true,
  preview: 'long',
  senders: 'name',
  attached: true,
  numbers: 'few',
  top: true,
  related: true,
  keymap: {},
  labels: [
    label(1, 'delivery', 'Delivery', 'orange'),
    label(2, 'order', 'Order', 'yellow'),
    label(3, 'bill', 'Bill', 'green'),
    label(4, 'travel', 'Travel', 'blue'),
    label(5, 'meeting', 'Meeting', 'purple'),
    label(6, 'sign-in', 'Sign-in', 'teal'),
  ],
  folders: [],
  rules: [],
  blocked: [],
  templates: [
    {
      id: 1,
      name: 'Got it',
      text: 'Got it, thank you! I’ll come back to you once I’ve had a proper look.',
    },
    {
      id: 2,
      name: 'I need a day',
      text: 'Thanks for this. I need a day for it, you’ll hear from me tomorrow.',
    },
    {
      id: 3,
      name: 'Let’s talk',
      text: 'Shall we talk about it? I’m free on ___ between ten and twelve.',
    },
  ],
  notify: 'important',
  sound: true,
  loud: { how: 'all', who: [] },
  ai: true,
  brain: 'local',
  model: { local: 'Medium', claude: 'claude-sonnet-5-6', openai: 'gpt-6.2-sol' },
  keys: { claude: false, openai: false },
  sorts: true,
  may: { read: 'on', sort: 'on', write: 'on', send: 'ask', delete: 'ask' },
  news: '',
}

/** Everything one can decide. */
export const settings = store(FIRST, 'keni settings')

/** An id that isn't taken. */
export const nextId = (all: { id: number }[]) => Math.max(0, ...all.map(({ id }) => id)) + 1

/** Every address with a place of its own on top: the accounts, and behind each the ones Keni has made for it. */
export const places = (owners: Owner[]) =>
  owners.flatMap(({ address, aliases = [] }) => [
    address,
    ...aliases.filter((one) => one.by).map((one) => one.address),
  ])

/** “All” and every one of them, in the order of the settings. */
export const accounts = () => ['All', ...places(settings.get().owners)]

export const ownerOf = (address: string) =>
  settings.get().owners.find((one) => one.address === address)

/** The account an address belongs to: itself, or the one its mail lands in. */
export const homeOf = (address: string) =>
  ownerOf(address) ??
  settings.get().owners.find((one) => one.aliases?.some((it) => it.address === address))

/** Every address one can write from, each with its name and its signature. */
export const senders = () =>
  settings.get().owners.flatMap(({ id, address, name, signature, aliases = [] }) => [
    { id, address, name, signature },
    ...aliases
      .filter((one) => one.by !== 'nobody')
      .map((one) => ({
        id,
        address: one.address,
        name: one.name || name,
        signature: one.signature || signature,
      })),
  ])
export const senderOf = (address: string) => senders().find((one) => one.address === address)

/** Changes one account and leaves the others alone. */
export const saveOwner = (address: string, patch: Partial<Owner>) =>
  settings.save({
    owners: settings
      .get()
      .owners.map((one) => (one.address === address ? { ...one, ...patch } : one)),
  })
