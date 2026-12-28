/** The answer people get while you’re away. */
export type Away = { on: boolean; from: number; until: number; subject: string; text: string }

export const NOT_AWAY: Away = { on: false, from: 0, until: 0, subject: '', text: '' }

/** `until` can be 0, for as long as it’s on. */
export const isAway = (away: Away, at = Date.now()) =>
  away.on && !!away.text.trim() && at >= away.from && (!away.until || at < away.until)

export function readAway(text: string): Away {
  try {
    return { ...NOT_AWAY, ...(JSON.parse(text || '{}') as Partial<Away>) }
  } catch {
    return NOT_AWAY
  }
}
