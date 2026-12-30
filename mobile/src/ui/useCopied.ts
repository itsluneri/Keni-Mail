import { useEffect, useRef, useState } from 'react'
import { copy } from '../data/store.ts'
import { yes } from './buzz.ts'

/** Copies a code and is true for a moment afterwards, so a button can say so. */
export function useCopied(code: string) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const run = () => {
    yes()
    void copy(code)
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1800)
  }
  return [copied, run] as const
}
