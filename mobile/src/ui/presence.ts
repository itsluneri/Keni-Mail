import { useCallback, useState } from 'react'

export type Shown<T> = { key: string; item: T; gone: boolean; fresh: boolean }
type Kept<T> = { items: T[]; page: string; shown: Shown<T>[] }

/**
 * Keeps things that left a list in their place until they have folded away, and marks the ones
 * that are new. A different `page` starts over without any of that.
 */
export function usePresence<T extends { key: string }>(items: T[], page: string) {
  const [kept, setKept] = useState<Kept<T>>(() => ({ items, page, shown: fresh(items) }))
  let now = kept
  if (kept.items !== items || kept.page !== page) {
    now = { items, page, shown: kept.page === page ? merge(kept.shown, items) : fresh(items) }
    setKept(now)
  }
  const drop = useCallback((key: string) => {
    setKept((all) => ({ ...all, shown: all.shown.filter((one) => one.key !== key || !one.gone) }))
  }, [])
  return [now.shown, drop] as const
}

const fresh = <T extends { key: string }>(items: T[]): Shown<T>[] =>
  items.map((item) => ({ key: item.key, item, gone: false, fresh: false }))

function merge<T extends { key: string }>(before: Shown<T>[], items: T[]): Shown<T>[] {
  const here = new Set(items.map((one) => one.key))
  const known = new Map(before.map((one) => [one.key, one]))
  // Whoever left stays behind the one that stood before it.
  const behind = new Map<string, Shown<T>[]>()
  let last = ''
  for (const one of before) {
    if (here.has(one.key)) last = one.key
    else behind.set(last, [...(behind.get(last) ?? []), { ...one, gone: true }])
  }
  const out = [...(behind.get('') ?? [])]
  for (const item of items) {
    const old = known.get(item.key)
    if (old && old.item === item && !old.gone) out.push(old)
    else out.push({ key: item.key, item, gone: false, fresh: old ? old.fresh : before.length > 0 })
    out.push(...(behind.get(item.key) ?? []))
  }
  return out
}
