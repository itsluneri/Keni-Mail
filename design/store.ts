import { useSyncExternalStore } from 'react'

/** Something the whole page knows. With a name it is remembered in this browser. */
export function store<T extends object>(first: T, name?: string) {
  let now = first
  try {
    if (name) now = { ...first, ...(JSON.parse(localStorage.getItem(name) ?? '{}') as Partial<T>) }
  } catch {
    // Nothing remembered yet.
  }
  const all = new Set<() => void>()
  let tied: ((before: T, after: T) => void) | undefined
  const get = () => now
  const listen = (run: () => void) => {
    all.add(run)
    return () => void all.delete(run)
  }
  return {
    get,
    listen,
    save(patch: Partial<T>) {
      const before = now
      now = { ...now, ...patch }
      if (name) localStorage.setItem(name, JSON.stringify(now))
      all.forEach((run) => run())
      tied?.(before, now)
    },
    /** Takes over what is known somewhere else already. */
    load(patch: Partial<T>) {
      now = { ...now, ...patch }
      if (name) localStorage.setItem(name, JSON.stringify(now))
      all.forEach((run) => run())
    },
    /** Somebody wants to hear about every change that is made here. */
    tie: (run: (before: T, after: T) => void) => void (tied = run),
    use: () => useSyncExternalStore(listen, get),
  }
}
