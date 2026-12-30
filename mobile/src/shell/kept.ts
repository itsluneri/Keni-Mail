import { useState } from 'react'

/** Holds on to something that was closed until it has finished leaving. */
export function useKept<T>(value: T | null) {
  const [kept, setKept] = useState(value)
  if (value && value !== kept) setKept(value)
  return [value ?? kept, () => setKept(null)] as const
}
