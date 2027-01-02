import type { IconName } from '../ui/icons.ts'
import type { Sorted } from './types.ts'

/** Which mails a mailbox shows that somebody has made, the same as on the computer. What is empty doesn’t matter. */
export type Wanted = {
  /** All of it has to fit, or one thing is enough. */
  all: boolean
  /** In these a comma means “or”. */
  from: string
  to: string
  words: string
  kinds: Sorted[]
  label: number
  unread: boolean
  starred: boolean
  files: boolean
  /** Whoever or whatever is in here never shows up, whatever else fits. */
  never: string
  where: 'inbox' | 'all'
  /** Only from the last so many days, or 0 for all of them. */
  days: number
}
export type Custom = { id: number; name: string; icon: string; want: Wanted }

export const ANY: Wanted = {
  all: true,
  from: '',
  to: '',
  words: '',
  kinds: [],
  label: 0,
  unread: false,
  starred: false,
  files: false,
  never: '',
  where: 'inbox',
  days: 0,
}

const says = (text: string) => text.split(',').some((one) => one.trim())
/** Whether it says anything about the mails. Without that it would just be the inbox again. */
export const wantsSomething = (want: Wanted) =>
  says(want.from) ||
  says(want.to) ||
  says(want.words) ||
  want.kinds.length > 0 ||
  !!want.label ||
  want.unread ||
  want.starred ||
  want.files

/** How many of the things behind “More” are used. */
export const extrasOf = ({ to, never, label, days, where, all }: Wanted) =>
  [says(to), says(never), label, days, where !== 'inbox', !all].filter(Boolean).length

export const BOX_ICONS = [
  'tag',
  'parcel',
  'cart',
  'receipt',
  'wallet',
  'bank',
  'key',
  'lock',
  'calendar',
  'plane',
  'car',
  'ticket',
  'home',
  'building',
  'briefcase',
  'book',
  'school',
  'users',
  'heart',
  'star',
  'gift',
  'food',
  'coffee',
  'leaf',
  'paw',
  'music',
  'film',
  'camera',
  'game',
  'bulb',
] as const satisfies IconName[]
/** On the computer the star has another name. */
export const boxIcon = (name: string): IconName =>
  BOX_ICONS.find((one) => one === (name === 'starred' ? 'star' : name)) ?? 'folder'

/** The ones from the computer. Its labels have other numbers there, so a mailbox that only asks for one is left out. */
export function customsFrom(look: unknown): Custom[] {
  const list = (look as { customs?: unknown } | undefined)?.customs
  if (!Array.isArray(list)) return []
  return (list as Partial<Custom>[]).flatMap((one) => {
    if (typeof one?.id !== 'number' || typeof one.name !== 'string' || !one.want) return []
    const want = { ...ANY, ...one.want, label: 0 }
    return wantsSomething(want)
      ? [{ id: one.id, name: one.name, icon: one.icon ?? 'users', want }]
      : []
  })
}
