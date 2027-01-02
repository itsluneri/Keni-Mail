import { useState } from 'react'

/**
 * Pages that lie on top of each other. What was closed stays until it has finished leaving, and what comes
 * new lies on top of everything. Each one is known by the very object that opened it.
 */
export function useLayers<T extends object>(now: T[]) {
  const [kept, setKept] = useState(now)
  const fresh = now.filter((one) => !kept.includes(one))
  const all = fresh.length ? [...kept, ...fresh] : kept
  if (fresh.length) setKept(all)
  const forget = (one: T) => setKept((was) => was.filter((each) => each !== one))
  return [all, forget] as const
}

const names = new WeakMap<object, string>()
let last = 0
export function nameOfLayer(one: object) {
  const known = names.get(one)
  if (known) return known
  const name = `layer${++last}`
  names.set(one, name)
  return name
}
