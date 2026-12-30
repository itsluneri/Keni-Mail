import { useEffect } from 'react'

/** Only Android has a Back of its own. In a browser Escape does the same, so it can be tried there. */
export function Back({ onBack }: { on: boolean; onBack: () => void }) {
  useEffect(() => {
    if (typeof document === 'undefined') return
    const press = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') onBack()
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [onBack])
  return null
}
