import type { PointerEvent } from 'react'
import type { What } from './list.tsx'
import { putAway, type Mail } from './mails.ts'
import type { Content, Item } from './menu.tsx'
import type { SignName } from './signs.tsx'

// What stands in each menu. Some lines do nothing on this page yet.

const ALL: [name: string, icon: SignName][] = [
  ['Inbox', 'read'],
  ['Important', 'important'],
  ['News', 'web'],
  ['Notifications', 'bell'],
  ['Other', 'other'],
  ['Sent', 'new'],
  ['Drafts', 'drafts'],
  ['Starred', 'starred'],
  ['Snoozed', 'snoozed'],
  ['Newsletters', 'news'],
  ['Archive', 'archive'],
  ['Spam', 'spam'],
  ['Trash', 'trash'],
]

/** Every mailbox there is. Those that aren't in the row stand in the menu, in this order. */
export const BOXES = ALL.map(([name]) => name)

export const moreMenu = (o: {
  boxes: string[]
  box: string
  count: (box: string) => number
  go: (name: string, word?: DOMRect) => void
  pickUp: (name: string, e: PointerEvent, word: HTMLElement) => void
}): Content => ({
  head: true,
  ...(o.boxes.length && { title: 'Mailboxes' }),
  sheet: ALL.filter(([name]) => o.boxes.includes(name)).map(([name, icon]): Item => ({
    label: name,
    icon,
    ...(o.count(name) && { hint: o.count(name) }),
    ...(name === o.box && { on: true }),
    run: (word) => o.go(name, word),
    grab: (e, word) => o.pickUp(name, e, word),
  })),
  base: [
    { label: 'Ask AI', icon: 'ai', hint: 'Ctrl J' },
    { label: 'Keyboard shortcuts', icon: 'keyboard', hint: '?' },
    { label: 'Settings', icon: 'settings', hint: 'Ctrl ,' },
    {
      label: 'Help',
      icon: 'help',
      more: [{ label: 'What’s new' }, { label: 'Report a problem' }, { label: 'About Keni' }],
    },
  ],
})

export const addMenu: Content = {
  title: 'Add account',
  sheet: [
    { label: 'Gmail', logo: 'gmail.com' },
    { label: 'Outlook', logo: 'outlook.live.com' },
    { label: 'iCloud', logo: 'icloud.com' },
    { label: 'Any other mailbox', icon: 'mail' },
  ],
  base: [{ label: 'Make a new address', icon: 'web' }],
}

type Do = false | (() => void)

const moves = (o: { left: Do; right: Do }): Item[] => [
  ...(o.left ? [{ label: 'Move left', icon: 'left' as const, run: o.left }] : []),
  ...(o.right ? [{ label: 'Move right', icon: 'right' as const, run: o.right }] : []),
]

export const accountMenu = (o: {
  name: string
  read: () => void
  left: Do
  right: Do
}): Content => ({
  title: o.name === 'All' ? 'All accounts' : o.name,
  sheet: [
    { label: 'Check for mail', icon: 'fetch' },
    { label: 'Mark all as read', icon: 'mail', turns: 'seen', run: o.read },
  ],
  base:
    o.name === 'All'
      ? [{ label: 'Settings', icon: 'settings', hint: 'Ctrl ,' }]
      : [
          ...moves(o),
          { label: 'Account settings', icon: 'settings' },
          { label: 'Remove account', icon: 'remove' },
        ],
})

export const boxMenu = (o: {
  name: string
  read: () => void
  loud: boolean
  toggle: () => void
  left: Do
  right: Do
  keep: Do
  hide: Do
}): Content => ({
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
    ...(o.keep ? [{ label: 'Keep in the row', icon: 'check' as const, run: o.keep }] : []),
    ...(o.hide ? [{ label: 'Hide', icon: 'hide' as const, run: o.hide }] : []),
  ],
})

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en', { weekday: 'short' })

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
      more: (['Important', 'News', 'Notifications', 'Other', 'Spam'] as const).map((name) => ({
        label: name,
        run: () =>
          o.set(
            name === 'Spam'
              ? { place: 'spam' }
              : { place: 'inbox', kind: name.toLowerCase() as Mail['kind'] },
            `moved to ${name}`,
          ),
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
              hint: 'U',
              run: () => act(unread ? 'read' : 'unread'),
            },
          ]),
      {
        label: starred ? 'Remove star' : 'Star',
        icon: starred ? 'unstar' : 'starred',
        turns: starred ? 'starred' : 'unstar',
        hint: 'S',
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
              hint: 'E',
              run: () => act(away),
            },
          ]),
      { label: 'Trash', icon: 'trash', hint: '#', run: () => act('trash') },
    ],
  }
}
