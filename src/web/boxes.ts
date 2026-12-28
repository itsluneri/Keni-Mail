import { folderKey, isIcon } from '../shared/folders.ts'
import type {
  Account,
  Color,
  Counts,
  Folder,
  Role,
  Settings,
  Sorted,
  View,
} from '../shared/types.ts'
import { TITLES } from './format.ts'
import { allGroups, keyOf, titleOf } from './groups.ts'
import type { IconName } from './icons.tsx'
import { get, saveSettings, useAccount, useApp } from './store.ts'

export const DIVIDER = '|'

export const ROLE_NAMES: Record<Role, string> = {
  inbox: 'Inbox',
  sent: 'Sent',
  drafts: 'Drafts',
  archive: 'Archive',
  trash: 'Trash',
  junk: 'Spam',
}

export { folderKey }

export type Box = {
  key: string
  view: View
  label: string
  icon: IconName
  color?: Color
  low?: boolean
}

export function numbers(
  counts: Counts,
  drafts: number,
  mode: Settings['numbers'] = 'few',
): Record<string, number> {
  const { unread } = counts
  if (mode === 'off') return {}
  if (mode === 'all') return { ...unread, drafts }
  const few = Object.entries(unread).filter(
    ([key]) => key === 'needs' || key === 'important' || key === 'inbox' || key.startsWith('f:'),
  )
  return { ...Object.fromEntries(few), drafts }
}

export const addresses = (accounts: Account[]) =>
  new Map(accounts.map((one) => [one.id, one.email]))

const FIXED: Box[] = [
  { key: 'needs', view: { kind: 'needs' }, label: 'Needs you', icon: 'reply' },
  ...(
    [
      ['important', 'flag'],
      ['news', 'mail-letter'],
      ['notifications', 'bell'],
      ['other', 'grid'],
    ] as [Sorted, IconName][]
  ).map(([category, icon]) => ({
    key: category,
    view: { kind: 'category' as const, category },
    label: TITLES[category],
    icon,
  })),
  { key: 'inbox', view: { kind: 'role', role: 'inbox' }, label: ROLE_NAMES.inbox, icon: 'inbox' },
  { key: 'starred', view: { kind: 'starred' }, label: 'Starred', icon: 'star' },
  { key: 'snoozed', view: { kind: 'snoozed' }, label: 'Snoozed', icon: 'clock' },
  { key: 'lists', view: { kind: 'lists' }, label: 'Newsletters', icon: 'mail-open' },
  ...(
    [
      ['sent', 'send'],
      ['drafts', 'pencil'],
      ['archive', 'archive'],
      ['junk', 'octagon'],
      ['trash', 'trash'],
    ] as [Role, IconName][]
  ).map(([role, icon]) => ({
    key: role,
    view: { kind: 'role' as const, role },
    label: ROLE_NAMES[role],
    icon,
  })),
]

/** How many of them start in the bar. The rest starts in the ••• menu. */
const UP = 6

export const labelKey = (id: number) => `l:${id}`

const BY_KEY = new Map(FIXED.map((one) => [one.key, one]))
const START = [
  ...FIXED.slice(0, UP).map((one) => one.key),
  DIVIDER,
  ...FIXED.slice(UP).map((one) => one.key),
]

export function orderOf(settings: Settings | null) {
  const own: string[] = allGroups().map(keyOf)
  const labels = get().labels.flatMap((one) => (one.on ? [labelKey(one.id)] : []))
  const kept = [...new Set(settings?.boxes ?? [])].filter(
    (key) =>
      key === DIVIDER ||
      key.startsWith('f:') ||
      BY_KEY.has(key) ||
      own.includes(key) ||
      labels.includes(key),
  )
  if (kept.length && !kept.includes('needs')) kept.unshift('needs')
  const order = kept.length ? [...kept, ...START.filter((key) => !kept.includes(key))] : [...START]
  const line = order.indexOf(DIVIDER)
  const inbox = order.indexOf('inbox')
  order.splice(
    inbox >= 0 && inbox < line ? inbox : line,
    0,
    ...own.filter((key) => !order.includes(key)),
  )
  const folders = get().accounts.flatMap((account) =>
    account.folders.filter((one) => !one.role).map((one) => folderKey(account.id, one.path)),
  )
  return [...order, ...folders.filter((key) => !order.includes(key))]
}

function ownBox(key: string, account: Account | undefined): Box | null {
  const group = account?.groups.find((one) => keyOf(one) === key)
  return group
    ? {
        key,
        view: { kind: 'category', category: keyOf(group) },
        label: group.name,
        icon: 'tag',
      }
    : null
}

function labelBox(key: string): Box | null {
  const label = get().labels.find((one) => labelKey(one.id) === key)
  return label
    ? {
        key,
        view: { kind: 'label', id: label.id },
        label: label.name,
        icon: 'tag',
        color: label.color,
      }
    : null
}

const folderBox = (key: string, folder: Folder): Box => ({
  key,
  view: { kind: 'folder', id: folder.id },
  label: folder.name,
  icon: isIcon(folder.icon) ? folder.icon : 'folder',
  color: folder.color,
})

export function arrange(settings: Settings | null, account: Account | undefined) {
  const order = orderOf(settings)
  const hidden = new Set(settings?.hidden ?? [])
  const mine = new Map(
    (account?.folders ?? [])
      .filter((one) => !one.role)
      .map((one) => [folderKey(account?.id ?? 0, one.path) as string, one]),
  )
  const icons = settings?.icons ?? {}
  const find = (key: string) => {
    const box = BY_KEY.get(key) ?? ownBox(key, account) ?? labelBox(key)
    const icon = icons[key]
    return box && icon && isIcon(icon) ? { ...box, icon } : box
  }
  const shown: (Box | null)[] = []
  const away: Box[] = []
  const folders: Box[] = []
  const gone: Box[] = []
  let low = false
  for (const key of order) {
    if (key === DIVIDER) {
      low = true
      shown.push(null)
      continue
    }
    const folder = mine.get(key)
    if (folder) {
      ;(hidden.has(key) ? gone : low ? folders : shown).push(folderBox(key, folder))
      continue
    }
    const box = find(key)
    if (!box) continue
    if (hidden.has(key)) away.push({ ...box, low })
    else shown.push(box)
  }
  return { shown, away, folders, gone }
}

export function foldersOf(settings: Settings | null, account: Account | undefined) {
  const { folders, gone } = arrange(settings, account)
  return [...folders, ...gone].flatMap((box) => {
    const { view } = box
    const folder = account?.folders.find((one) => view.kind === 'folder' && one.id === view.id)
    return folder ? [folder] : []
  })
}

export function useBoxes() {
  const settings = useApp((s) => s.settings)
  return arrange(settings, useAccount())
}

export function move(key: string, before: string | null, after: string | null = null) {
  const rest = orderOf(get().settings).filter((one) => one !== key)
  const next = before === null ? -1 : rest.indexOf(before)
  const last = after === null ? -1 : rest.indexOf(after)
  rest.splice(next >= 0 ? next : last >= 0 ? last + 1 : rest.length, 0, key)
  void saveSettings({ boxes: rest })
}

export function show(key: string, on: boolean) {
  const hidden = (get().settings?.hidden ?? []).filter((one) => one !== key)
  void saveSettings({ hidden: on ? hidden : [...hidden, key] })
}

export function viewName(view: View, folders: { id: number; name: string }[]) {
  switch (view.kind) {
    case 'folder':
      return folders.find((one) => one.id === view.id)?.name ?? 'Folder'
    case 'search':
      return 'Search'
    case 'category':
      return titleOf(view.category)
    case 'label':
      return get().labels.find((one) => one.id === view.id)?.name ?? 'Label'
    default:
      return FIXED.find((one) => JSON.stringify(one.view) === JSON.stringify(view))?.label ?? ''
  }
}

export function boxViews(): View[] {
  const { settings, accounts, accountId } = get()
  const account = accounts.find((one) => one.id === accountId)
  const { shown, folders } = arrange(settings, account)
  return [...shown, ...folders].flatMap((one) => (one ? [one.view] : []))
}

export function home(id = get().accountId): View {
  const { settings, accounts } = get()
  const account = accounts.find((one) => one.id === id)
  const { shown } = arrange(settings, account)
  // “Needs you” is empty on a good day, so the app starts in the mailbox next to it.
  return shown.find((one) => one && one.key !== 'needs')?.view ?? FIXED[1]!.view
}

export const allUp = (settings: Settings | null) => {
  const order = orderOf(settings)
  const line = order.indexOf(DIVIDER)
  return !FIXED.some((one) => order.indexOf(one.key) > line)
}

export function raise(all: boolean) {
  const rest = orderOf(get().settings).filter((one) => one !== DIVIDER)
  const system = FIXED.slice(UP).map((one) => one.key)
  const folders = rest.filter((one) => one.startsWith('f:'))
  const low = rest.filter((one) => system.includes(one))
  const high = rest.filter((one) => !system.includes(one) && !one.startsWith('f:'))
  void saveSettings({
    boxes: all ? [...high, ...low, DIVIDER, ...folders] : [...high, DIVIDER, ...low, ...folders],
  })
}

export const isSystem = (box: Box) => FIXED.indexOf(BY_KEY.get(box.key) ?? FIXED[0]!) >= UP

export const setIcon = (key: string, icon: string) => {
  const { [key]: _, ...rest } = get().settings?.icons ?? {}
  void saveSettings({ icons: icon === 'tag' ? rest : { ...rest, [key]: icon } })
}

export function iconOfView(view: View): IconName {
  if (view.kind === 'search') return 'search'
  if (view.kind === 'label') return 'tag'
  const { settings, accounts, accountId } = get()
  const same = JSON.stringify(view)
  const { shown, away, folders, gone } = arrange(
    settings,
    accounts.find((one) => one.id === accountId) ?? accounts[0],
  )
  return (
    [...shown, ...away, ...folders, ...gone].find((one) => one && JSON.stringify(one.view) === same)
      ?.icon ?? 'folder'
  )
}
