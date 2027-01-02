import type { IconName } from '../ui/icons.ts'
import { boxIcon, type Custom } from './custom.ts'
import type { Account, Counts, Scope, Sort, View } from './types.ts'

export type Nothing = { title: string; text: string }
export type Box = {
  /** How it is called in the row of words. */
  key: string
  name: string
  icon: IconName
  view: View
  sort: Sort
  nothing: Nothing
  /** Somebody made it. */
  own?: boolean
}

const box = (
  key: string,
  name: string,
  icon: IconName,
  view: View,
  sort: Box['sort'],
  title: string,
  text = '',
): Box => ({ key, name, icon, view, sort, nothing: { title, text } })

/** The mailboxes everybody has, in the order they stand in the row above the list. */
const BOXES: Box[] = [
  box('inbox', 'Inbox', 'inbox', 'inbox', 'all', 'All done', 'Pull down to look for new mail.'),
  box('important', 'Important', 'important', 'inbox', 'important', 'Nothing important'),
  box('news', 'News', 'news', 'inbox', 'news', 'No newsletters'),
  box('notifications', 'Notifications', 'bell', 'inbox', 'notifications', 'No notifications'),
  box('other', 'Other', 'other', 'inbox', 'other', 'Nothing else here'),
  box('sent', 'Sent', 'sent', 'sent', 'all', 'No sent mail'),
  box('drafts', 'Drafts', 'draft', 'drafts', 'all', 'No drafts', 'Unsent mail is saved here.'),
  box(
    'starred',
    'Starred',
    'star',
    'starred',
    'all',
    'No starred mail',
    'Star a mail to find it here.',
  ),
  box(
    'snoozed',
    'Snoozed',
    'clock',
    'snoozed',
    'all',
    'No snoozed mail',
    'Snooze a mail to hide it until later.',
  ),
  box('archive', 'Archive', 'archive', 'archive', 'all', 'No archived mail'),
  box('spam', 'Spam', 'spam', 'junk', 'all', 'No spam', 'Suspicious mail lands here.'),
  box('trash', 'Trash', 'trash', 'trash', 'all', 'Trash is empty'),
]

/** Those, and the ones somebody made: kinds of mail next to the other kinds, and the rest at the end. */
export function boxesOf(accounts: Account[], scope: Scope, customs: Custom[] = []): Box[] {
  const some = accounts.filter((one) => !scope || one.id === scope)
  const kinds = some.flatMap(({ kinds }) =>
    kinds.map(({ id, name }): Box => ({
      ...box(id, name, 'people', 'inbox', id, `Nothing in ${name}`),
      own: true,
    })),
  )
  const made = some.flatMap(({ boxes }) =>
    boxes.map(({ id, name }): Box => ({
      ...box(`box:${id}`, name, 'folder', `box:${id}`, 'all', `Nothing in ${name}`),
      own: true,
    })),
  )
  const wanted = customs.map(({ id, name, icon }) =>
    box(`want:${id}`, name, boxIcon(icon), `want:${id}`, 'all', `Nothing in ${name}`),
  )
  const at = BOXES.findIndex((one) => one.key === 'sent')
  return [...BOXES.slice(0, at), ...kinds, ...wanted, ...BOXES.slice(at), ...made]
}

/** Where the open one stands among them. */
export const placeOf = (boxes: Box[], view: View, sort: Sort) =>
  Math.max(
    0,
    boxes.findIndex((one) => one.view === view && one.sort === sort),
  )

/** The number behind its name, where one matters. */
export const countOf = (key: string, counts: Counts) =>
  key === 'inbox' ? counts.unread : key === 'drafts' ? counts.drafts : 0
