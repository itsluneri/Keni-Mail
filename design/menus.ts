import type { PointerEvent } from 'react'
import { nameOf } from '../src/shared/domain.ts'
import type { Address, Message } from '../src/shared/types.ts'
import { accountIcon, setIcon } from './account-icon.tsx'
import { openSettings, ui, desk } from './desk.ts'
import { hintOf } from './keymap.ts'
import type { What } from './list.tsx'
import { putAway, type Mail } from './mails.ts'
import type { Content, Item } from './menu.tsx'
import { rule } from './prefs.tsx'
import { iconOf as signOf } from './label.tsx'
import { moveTo } from './rules.ts'
import { nextId, settings, type Folder, homeOf } from './settings.ts'
import type { Box } from './side.tsx'
import type { SignName } from './signs.tsx'
import { LETTERS, NEEDS, SORTS, type Sort } from './sorting.ts'

// What stands in each menu.

const ALL: [name: string, icon: SignName][] = [
  ['Inbox', 'read'],
  [NEEDS, 'check-circle'],
  ['Important', 'important'],
  ['News', 'news'],
  [LETTERS, 'mail'],
  ['Notifications', 'bell'],
  ['Other', 'other'],
  ['Sent', 'new'],
  ['Drafts', 'drafts'],
  ['Starred', 'starred'],
  ['Snoozed', 'snoozed'],
  ['Archive', 'archive'],
  ['Spam', 'spam'],
  ['Trash', 'trash'],
]

/** Every mailbox there is. Those that aren't in the row stand in the menu, in this order. */
export const BOXES = ALL.map(([name]) => name)
/** The ones that stand in the row until somebody chooses others. */
export const ROW = ['Inbox', 'Important', 'News', 'Notifications', 'Other', 'Sent']

/** The names of those somebody has made. */
export const ownBoxes = () => settings.get().customs.map(({ name }) => name)

/** Every mailbox has its own name, whoever has made it. */
export const nameTaken = (name: string) =>
  ['All', ...BOXES, ...ownBoxes(), ...settings.get().folders.map((one) => one.name)].some(
    (one) => one.toLowerCase() === name.toLowerCase(),
  )

/** A mailbox or a folder with its sign. */
export function boxOf(name: string): Box {
  const icon = ALL.find(([one]) => one === name)?.[1]
  if (icon) return { name, icon }
  const own = settings.get().customs.find((one) => one.name === name)
  if (own) return { name, icon: signOf(own.icon) ?? 'mailbox' }
  const color = settings.get().folders.find((one) => one.name === name)?.color
  return { name, icon: 'folder', ...(color && { color }) }
}
/** All of them, the chosen ones first. The keys 1 to 9 go by that. */
export const boxesNow = () =>
  [
    ...new Set([
      ...desk.boxes(),
      ...BOXES,
      ...ownBoxes(),
      ...settings.get().folders.map(({ name }) => name),
    ]),
  ].map(boxOf)

export const folderMenu = (done: (name: string) => void, back?: () => void): Content => ({
  title: 'New folder',
  ...(back && { back }),
  ask: {
    hint: 'Receipts',
    does: 'Create',
    run: (name) => {
      const { folders } = settings.get()
      const taken = [...BOXES, ...ownBoxes(), ...folders.map((one) => one.name)].find(
        (one) => one.toLowerCase() === name.toLowerCase(),
      )
      if (!taken) settings.save({ folders: [...folders, { id: nextId(folders), name, color: '' }] })
      done(taken ?? name)
    },
  },
  sheet: [],
})

/** The mailboxes that aren't in the row, and what is about the app itself. Everything else has its own place. */
export const moreMenu = (o: {
  /** They stand on the side already. */
  side: boolean
  boxes: string[]
  folders: Folder[]
  box: string
  count: (box: string) => number
  go: (name: string) => void
  pickUp: (name: string, e: PointerEvent, word: HTMLElement) => void
  /** There is news. */
  fresh: boolean
}): Content => {
  const line = (name: string): Item => {
    const { icon, color } = boxOf(name)
    return {
      label: name,
      ...(color === undefined ? { icon } : { color }),
      ...(o.count(name) && { hint: o.count(name) }),
      ...(name === o.box && { on: true }),
      run: () => o.go(name),
      grab: (e, word) => o.pickUp(name, e, word),
    }
  }
  const about: Item[] = [
    {
      label: 'What’s new',
      icon: 'gift',
      ...(o.fresh && { fresh: true }),
      run: () => ui.save({ panel: { name: 'news' } }),
    },
    { label: 'Support', icon: 'help', run: () => desk.write('support') },
  ]
  if (o.side) return { sheet: about }
  return {
    head: true,
    sheet: [
      ...o.boxes.map(line),
      ...o.folders.map(({ name }) => line(name)),
      { label: 'Add mailbox', icon: 'plus', run: () => ui.save({ panel: { name: 'box' } }) },
    ],
    base: [
      { label: 'Settings', icon: 'settings', hint: hintOf('settings'), run: () => openSettings() },
      ...about,
    ],
  }
}

/** What one sees of the mails, and in which order. It stays open, so one can try things out. */
export const viewMenu = (o: { sort: Sort; sortBy: (sort: Sort) => void }): Content => {
  const now = settings.get()
  const turn = (name: 'headings' | 'attached' | 'logos', label: string, icon: SignName): Item => ({
    label,
    icon,
    on: now[name],
    stays: true,
    run: () => settings.save({ [name]: !now[name] }),
  })
  return {
    title: 'Show',
    sheet: [
      turn('headings', 'Headings', 'calendar'),
      {
        label: 'Preview',
        icon: 'file-text',
        on: now.preview !== 'off',
        stays: true,
        run: () => settings.save({ preview: now.preview === 'off' ? 'long' : 'off' }),
      },
      turn('attached', 'Files', 'files'),
      turn('logos', 'Logos', 'image'),
    ],
    base: [
      {
        label: 'Sort by',
        icon: 'list-ordered',
        more: SORTS.map(([one, label]) => ({
          label,
          ...(one === o.sort && { on: true }),
          run: () => o.sortBy(one),
        })),
      },
      { label: 'View settings', icon: 'settings', run: () => openSettings('view') },
    ],
  }
}

const add = (kind: string) => () => ui.save({ panel: { name: 'add', kind } })
export const addMenu: Content = {
  title: 'Add account',
  sheet: [
    { label: 'Gmail', logo: 'Gmail', run: add('Gmail') },
    { label: 'iCloud', logo: 'iCloud', run: add('iCloud') },
    { label: 'Outlook', logo: 'Outlook', run: add('Outlook') },
    { label: 'Yahoo', logo: 'Yahoo', run: add('Yahoo') },
    { label: 'All others', icon: 'mail', run: () => ui.save({ panel: { name: 'add' } }) },
  ],
  base: [
    {
      label: 'Make a new address',
      icon: 'web',
      run: () => ui.save({ panel: { name: 'add', step: 'new' } }),
    },
  ],
}

type Do = false | (() => void)

type Moves = {
  left: Do
  right: Do
  /** They stand below each other. */
  down?: boolean
}
const moves = ({ left, right, down }: Moves): Item[] => [
  ...(left
    ? [
        {
          label: down ? 'Move up' : 'Move left',
          icon: down ? ('arrow-up' as const) : ('left' as const),
          run: left,
        },
      ]
    : []),
  ...(right
    ? [
        {
          label: down ? 'Move down' : 'Move right',
          icon: down ? ('arrow-down' as const) : ('right' as const),
          run: right,
        },
      ]
    : []),
]

/** Compact mode is only there once an account has an icon, and off until somebody wants it. */
const iconItems = (address: string, pick: () => void): Item[] => {
  const mine = accountIcon(address)
  return [
    { label: mine ? 'Change icon' : 'Add an icon', icon: mine?.icon ?? 'image', run: pick },
    ...(mine
      ? [
          {
            label: 'Compact mode',
            icon: 'hide' as const,
            on: mine.compact,
            run: () => setIcon(address, { compact: !mine.compact }),
          },
        ]
      : []),
  ]
}

export const accountMenu = (
  o: Moves & {
    name: string
    read: () => void
    /** Goes to the menu with the icons. */
    icon: () => void
  },
): Content => ({
  title: o.name === 'All' ? 'All accounts' : o.name,
  sheet: [
    { label: 'Check for mail', icon: 'fetch', run: () => desk.sync() },
    { label: 'Mark all as read', icon: 'mail', turns: 'seen', run: o.read },
  ],
  base:
    o.name === 'All'
      ? [
          {
            label: 'Settings',
            icon: 'settings',
            hint: hintOf('settings'),
            run: () => openSettings(),
          },
        ]
      : [
          ...moves(o),
          ...iconItems(o.name, o.icon),
          {
            label: 'Account settings',
            icon: 'settings',
            run: () => openSettings('accounts', homeOf(o.name)?.address ?? o.name),
          },
        ],
})

export const boxMenu = (
  o: Moves & {
    name: string
    read: () => void
    loud: boolean
    toggle: () => void
    keep: Do
    hide: Do
    /** It is one of your own. */
    folder: boolean
    /** It is a mailbox you have made. */
    own?: number | undefined
  },
): Content => ({
  title: o.name,
  sheet: [
    { label: 'Mark all as read', icon: 'mail', turns: 'seen', run: o.read },
    {
      label: o.loud ? 'Turn off notifications' : 'Turn on notifications',
      icon: o.loud ? 'bell' : 'quiet',
      turns: o.loud ? 'quiet' : 'bell',
      run: o.toggle,
    },
  ],
  base: [
    ...moves(o),
    ...(o.keep
      ? [
          {
            label: o.down ? 'Put it on top' : 'Keep in the row',
            icon: 'check' as const,
            run: o.keep,
          },
        ]
      : []),
    ...(o.hide
      ? [{ label: o.down ? 'Put it below' : 'Hide', icon: 'hide' as const, run: o.hide }]
      : []),
    ...(o.own
      ? [
          {
            label: 'Edit this mailbox',
            icon: 'sliders' as const,
            run: () => ui.save({ panel: { name: 'box', id: o.own! } }),
          },
        ]
      : []),
    {
      label: 'New mailbox',
      icon: 'plus' as const,
      run: () => ui.save({ panel: { name: 'box' } }),
    },
    ...(o.folder
      ? [
          {
            label: 'Rename or delete',
            icon: 'folder' as const,
            run: () => openSettings('mail', 'folders'),
          },
        ]
      : []),
  ],
})

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en', { weekday: 'short' })

/** The moments one usually means by “later”, or any other day. For snoozing, waiting and sending. */
export function laterMenu(o: {
  title: string
  pick: (at: number) => void
  /** Opens the calendar. */
  other: () => void
  stop?: Item | undefined
}): Content {
  const now = new Date()
  const on = (days: number, hour: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour)
  const monday = (8 - now.getDay()) % 7 || 7
  const soon = new Date(now.getTime() + 3_600_000)
  const at = (label: string, when: Date, hint = clock.format(when)): Item => ({
    label,
    hint,
    run: () => o.pick(when.getTime()),
  })
  return {
    title: o.title,
    sheet: [
      at('In an hour', soon),
      ...(now.getHours() < 17 ? [at('This evening', on(0, 18))] : []),
      at('Tomorrow', on(1, 8)),
      ...(monday > 1 ? [at('Next week', on(monday, 8), 'Mon 08:00')] : []),
    ],
    base: [{ label: 'Pick a day', icon: 'date', run: o.other }, ...(o.stop ? [o.stop] : [])],
  }
}

const iconOf = (box: string) => ALL.find(([name]) => name === box)![1]

/** Every place an open mail can go to. */
export function moveMenu(o: {
  mail: Mail
  set: (patch: Partial<Mail>, said: string) => void
  /** Asks for the name of a new folder. */
  folder: () => void
}): Content {
  const { place, kind } = o.mail
  const { folders } = settings.get()
  return {
    title: 'Move to',
    sheet: [
      ...(['Important', 'News', 'Notifications', 'Other'] as const).map((name) => {
        const here = place === 'inbox' && kind === name.toLowerCase()
        return {
          label: name,
          icon: iconOf(name),
          ...(here && { on: true }),
          run: () => {
            if (!here) o.set(moveTo(name), `moved to ${name}`)
          },
        }
      }),
      ...folders.map(({ id, name, color }) => {
        const here = place === 'folder' && o.mail.folder === id
        return {
          label: name,
          ...(color ? { color } : { icon: 'folder' as const }),
          ...(here && { on: true }),
          run: () => {
            if (!here) o.set(moveTo(name), `moved to ${name}`)
          },
        }
      }),
      { label: 'New folder', icon: 'plus', run: o.folder },
    ],
    base: (['Archive', 'Spam', 'Trash'] as const)
      .filter((name) => place !== name.toLowerCase())
      .map((name) => ({
        label: name,
        icon: name === 'Spam' ? 'octagon' : iconOf(name),
        run: () =>
          o.set(
            { place: name.toLowerCase() as Mail['place'], until: undefined },
            `moved to ${name}`,
          ),
      })),
  }
}

export const labelMenu = (o: {
  now: number
  pick: (id: number) => void
  /** Asks for the name of a new one. */
  add: () => void
}): Content => ({
  title: 'Label',
  sheet: settings.get().labels.map(({ id, name, color, icon }) => ({
    label: name,
    color,
    ...(icon && { mark: icon }),
    ...(id === o.now && { on: true }),
    run: () => o.pick(id === o.now ? 0 : id),
  })),
  base: [
    ...(o.now ? [{ label: 'No label', icon: 'remove' as const, run: () => o.pick(0) }] : []),
    { label: 'New label', icon: 'plus', run: o.add },
  ],
})

export const newLabelMenu = (pick: (id: number) => void, back?: () => void): Content => ({
  title: 'New label',
  ...(back && { back }),
  ask: {
    hint: 'Garden',
    does: 'Create',
    run: (name) => {
      const { labels } = settings.get()
      const id = nextId(labels)
      settings.save({
        labels: [...labels, { id, kind: '', name, color: 'blue', about: '', on: true }],
      })
      pick(id)
    },
  },
  sheet: [],
})

/** What the AI can do with an open mail. */
export const aiMenu = (o: {
  /** Somebody waits for an answer to it. */
  answers: boolean
  write: () => void
  sum: () => void
  todo: () => void
}): Content => ({
  title: 'AI',
  sheet: [
    ...(o.answers
      ? [
          {
            label: 'Write a reply',
            icon: 'write' as const,
            hint: hintOf('suggest'),
            run: o.write,
          },
        ]
      : []),
    { label: 'Sum it up', icon: 'list', run: o.sum },
    { label: 'What do I have to do?', icon: 'check-circle', run: o.todo },
  ],
  base: [
    {
      label: 'Ask something else',
      icon: 'ask',
      hint: hintOf('ask'),
      run: () => ui.save({ asks: true }),
    },
    { label: 'AI settings', icon: 'settings', run: () => openSettings('ai') },
  ],
})

type Sender = {
  who: Address
  kind: Mail['kind']
  /** All of its mail goes there from now on. */
  sort: (kind: Mail['kind'], name: string) => void
  block: () => void
}
/** What one can decide about a sender. */
const senderItems = ({ who, kind, sort, block }: Sender): Item[] => [
  ...(['Important', 'News', 'Notifications', 'Other'] as const)
    .filter((name) => name.toLowerCase() !== kind)
    .map((name) => ({
      label: `Always in ${name}`,
      run: () => sort(name.toLowerCase() as Mail['kind'], name),
    })),
  {
    label: 'Make a rule',
    run: () => {
      rule.from = who.address
      openSettings('mail', 'rules')
    },
  },
  { label: `Block ${nameOf(who).split(' ')[0]}`, run: block },
]

/** For the name above a mail. */
export const whoMenu = (
  o: Sender & { write: () => void; find: () => void; copy: () => void },
): Content => {
  const items = senderItems(o)
  return {
    title: nameOf(o.who),
    sheet: [
      { label: 'Write a mail', icon: 'write', run: o.write },
      { label: 'See all their mail', icon: 'search', run: o.find },
      { label: 'Copy the address', icon: 'copy', turns: 'check', run: o.copy },
    ],
    base: [
      { label: 'Sort their mail', icon: 'folder', more: items.slice(0, -2) },
      { ...items.at(-2)!, icon: 'filter' },
      { ...items.at(-1)!, icon: 'block' },
    ],
  }
}

/** For one mail of a conversation. */
export function partMenu(
  o: Sender & {
    message: Message
    muted: boolean
    /** There are more mails in the conversation. */
    several: boolean
    print: (one: boolean) => void
    window: () => void
    /** It is in Spam or Trash already. */
    off: boolean
    write: (how: 'reply' | 'forward') => void
    copy: () => void
    unread: () => void
    mute: () => void
    spam: () => void
  },
): Content {
  const { message, several } = o
  return {
    sheet: [
      { label: 'Reply to this', icon: 'reply', run: () => o.write('reply') },
      { label: 'Forward this', icon: 'forward', run: () => o.write('forward') },
      { label: 'Copy the address', icon: 'at-sign', turns: 'check', run: o.copy },
      ...(message.mine
        ? []
        : [
            {
              label: 'Mark as unread',
              icon: 'seen' as const,
              turns: 'mail' as const,
              hint: hintOf('unread'),
              run: o.unread,
            },
          ]),
    ],
    base: [
      { label: 'Open in its own window', icon: 'window', hint: hintOf('window'), run: o.window },
      ...(several
        ? [{ label: 'Print this mail', icon: 'printer' as const, run: () => o.print(true) }]
        : []),
      {
        label: several ? 'Print everything' : 'Print or save as PDF',
        icon: 'printer',
        hint: hintOf('print'),
        run: () => o.print(false),
      },
      ...(message.mine || o.off
        ? []
        : [
            {
              label: `Mail from ${nameOf(o.who).split(' ').slice(0, 2).join(' ')}`,
              icon: 'filter' as const,
              more: senderItems(o),
            },
            {
              label: o.muted ? 'Stop muting' : 'Mute',
              icon: 'bell-off' as const,
              hint: hintOf('mute'),
              run: o.mute,
            },
            { label: 'Spam', icon: 'octagon' as const, hint: hintOf('spam'), run: o.spam },
          ]),
    ],
  }
}

/** For one mail or for all that are picked. */
export function mailMenu(o: {
  mails: Mail[]
  act: (what: What) => void
  set: (patch: Partial<Mail>, said: string) => void
}): Content {
  const { mails, act } = o
  const unread = mails.some((mail) => mail.unread)
  const starred = mails.every((mail) => mail.starred)
  const away = putAway(mails)
  // What you wrote yourself is never unread, and it doesn't come back later.
  const mine = mails.some((mail) => mail.place === 'sent' || mail.place === 'drafts')
  const drafts = mails.some((mail) => mail.place === 'drafts')
  const now = new Date()
  const hour = now.getHours()
  const on = (days: number, at: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, at)
  const snooze = (label: string, at: Date, hint: string): Item => ({
    label,
    hint,
    run: () =>
      o.set(
        { place: 'snoozed', until: at.getTime() },
        `snoozed until ${day.format(at)} ${clock.format(at)}`,
      ),
  })
  const later: Item[] = [
    {
      label: 'Snooze',
      icon: 'snoozed',
      more: [
        ...(hour < 20
          ? [snooze('Later today', on(0, hour + 3), clock.format(on(0, hour + 3)))]
          : []),
        snooze('Tomorrow', on(1, 8), '08:00'),
        snooze('Next week', on((8 - now.getDay()) % 7 || 7, 8), 'Mon 08:00'),
      ],
    },
    {
      label: 'Move to',
      icon: 'right',
      more: [
        'Important',
        'News',
        'Notifications',
        'Other',
        ...settings.get().folders.map(({ name }) => name),
        'Spam',
      ].map((name) => ({
        label: name,
        run: () => o.set(moveTo(name), `moved to ${name}`),
      })),
    },
  ]
  return {
    title: mails.length === 1 ? mails[0]!.who || 'Draft' : `${mails.length} mails`,
    sheet: [
      ...(mine
        ? []
        : [
            {
              label: unread ? 'Mark as read' : 'Mark as unread',
              icon: unread ? ('mail' as const) : ('seen' as const),
              turns: unread ? ('seen' as const) : ('mail' as const),
              hint: hintOf('unread'),
              run: () => act(unread ? 'read' : 'unread'),
            },
          ]),
      {
        label: starred ? 'Remove star' : 'Star',
        icon: starred ? 'unstar' : 'starred',
        turns: starred ? 'starred' : 'unstar',
        hint: hintOf('star'),
        run: () => act(starred ? 'unstar' : 'star'),
      },
    ],
    base: [
      ...(mine ? [] : later),
      ...(drafts
        ? []
        : [
            {
              label: away === 'archive' ? 'Archive' : 'Move to Inbox',
              icon: away === 'archive' ? ('archive' as const) : ('read' as const),
              hint: hintOf('archive'),
              run: () => act(away),
            },
          ]),
      { label: 'Trash', icon: 'trash', hint: hintOf('trash'), run: () => act('trash') },
    ],
  }
}
