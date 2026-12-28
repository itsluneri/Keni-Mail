import type { Address, Category, Group, Own, Sorted } from '../shared/types.ts'
import { engine } from './engine.ts'
import { TITLES, nameOf } from './format.ts'
import { ruleFor } from './Rules.tsx'
import {
  CATEGORIES,
  accountFor,
  fail,
  get,
  goView,
  hideToast,
  saveSettings,
  toast,
} from './store.ts'
import type { MenuItem } from './ui.tsx'

export const keyOf = (group: Group): Own => `own:${group.id}`

export const allGroups = () => get().accounts.flatMap((one) => one.groups)

export const titleOf = (category: Category) =>
  category in TITLES
    ? TITLES[category as Sorted]
    : (allGroups().find((one) => keyOf(one) === category)?.name ?? 'Category')

export const briefly = (who: Address) => {
  const name = nameOf(who)
  return name.length > 26 ? `${name.slice(0, 25).trim()}…` : name
}

export async function newGroup(who: Address, accountId = accountFor()) {
  const name = nameOf(who).slice(0, 40)
  try {
    const id = await engine.addGroup(accountId, name, [who.address])
    toast(`${name} has its own category now`, {
      label: 'Open',
      run: () => {
        hideToast()
        goView({ kind: 'category', category: `own:${id}` })
      },
    })
  } catch (error) {
    fail(error)
  }
}

export async function dropGroup(id: number) {
  const key: Own = `own:${id}`
  const { view, settings } = get()
  if (view.kind === 'category' && view.category === key)
    goView({ kind: 'category', category: 'important' })
  await engine.removeGroup(id)
  const without = (list: string[] = []) => list.filter((one) => one !== key)
  void saveSettings({
    boxes: without(settings?.boxes),
    hidden: without(settings?.hidden),
    notifyFor: without(settings?.notifyFor),
  })
}

export function put(who: Address, category: Category | null, name = '', accountId = accountFor()) {
  void engine.categorize(accountId, who.address, category)
  toast(
    category
      ? `${briefly(who)} now goes to ${titleOf(category)}`
      : `${briefly(who)} is no longer in ${name}`,
  )
}

/** Everything you can decide about a sender. */
export function senderItems(
  who: Address,
  accountId = accountFor(),
  now: Category | '' = '',
): MenuItem[] {
  const account = get().accounts.find((one) => one.id === accountId)
  const blocked = !!account?.blocked.some((one) => one.address === who.address)
  return [
    ...CATEGORIES.filter((one) => one !== now).map((one) => ({
      label: `Always put in ${TITLES[one]}`,
      icon: 'inbox' as const,
      run: () => put(who, one, '', accountId),
    })),
    ...placeItems(who, accountId),
    { label: 'Make a rule…', icon: 'filter', run: () => ruleFor(who, accountId) },
    {
      label: blocked ? `Unblock ${briefly(who)}` : `Block ${briefly(who)}`,
      icon: 'block',
      danger: !blocked,
      run: () => void Promise.resolve(engine.block(accountId, who.address, !blocked)).catch(fail),
    },
  ]
}

function placeItems(who: Address, accountId: number): MenuItem[] {
  const { accounts } = get()
  const groups = accounts.find((one) => one.id === accountId)?.groups ?? []
  const now = groups.find((one) => one.senders.some((it) => it.address === who.address))
  return [
    ...groups
      .filter((one) => one !== now)
      .map((one) => ({
        label: `Always put in ${one.name}`,
        icon: 'tag' as const,
        run: () => put(who, keyOf(one), '', accountId),
      })),
    now
      ? {
          label: `Take out of ${now.name}`,
          icon: 'tag',
          run: () => put(who, null, now.name, accountId),
        }
      : {
          label: `New category for ${briefly(who)}`,
          icon: 'tag',
          run: () => void newGroup(who, accountId),
        },
  ]
}
