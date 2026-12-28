import type { ListTarget } from '../shared/types.ts'

export type NamedList = { target: ListTarget; label: string }

export function nameLists(lists: ListTarget[], accounts: Map<number, string>): NamedList[] {
  const byAddress = Map.groupBy(lists, (list) => list.address)
  return lists.map((target) => {
    const { address, accountId } = target
    const label =
      byAddress.get(address)!.length > 1
        ? `${address} to ${accounts.get(accountId) ?? `account ${accountId}`}`
        : address
    return { target, label }
  })
}
