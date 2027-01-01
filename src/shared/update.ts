export type Update = {
  // off: this copy doesn't update itself. manual: there is a new version, but it has to be downloaded by hand.
  state: 'idle' | 'checking' | 'latest' | 'loading' | 'ready' | 'manual' | 'failed' | 'off'
  current: string
  next: string
  notes: string
  percent: number
}

export const NO_UPDATE: Update = { state: 'idle', current: '', next: '', notes: '', percent: 0 }

/** What one should hear about it, and what one can do. On a Mac a new version has to be downloaded by hand. */
export function tellUpdate({ state, next }: Pick<Update, 'state' | 'next'>) {
  if (state === 'ready') return { text: `Keni Mail ${next} is ready`, label: 'Restart', next }
  if (state === 'manual') return { text: `Keni Mail ${next} is out`, label: 'Download', next }
  return undefined
}

type Notes = string | { note?: string | null }[] | null | undefined

export function plainNotes(notes: Notes) {
  const text = Array.isArray(notes) ? notes.map((one) => one.note ?? '').join('\n') : (notes ?? '')
  return text
    .replace(/<li[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^[\s#*-]+/, '').trim())
    .filter(Boolean)
    .slice(0, 6)
    .join('\n')
}
