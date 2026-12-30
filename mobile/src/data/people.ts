import type { Address } from './types.ts'

export const ADDRESS = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/

export const nameOf = (who: Address) => who.name || who.address
export const firstOf = (who: Address) => who.name.split(' ')[0] || who.address

/** Reads “Ida Holm <ida@example.com>” or just an address. */
export function person(text: string): Address | null {
  const full = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(text)
  const who = full
    ? { name: full[1]?.trim() ?? '', address: full[2]?.trim() ?? '' }
    : { name: '', address: text.trim().replace(/[,;]+$/, '') }
  return ADDRESS.test(who.address) ? who : null
}

export const prefixed = (prefix: string, subject: string) =>
  new RegExp(`^${prefix}:`, 'i').test(subject) ? subject : `${prefix}: ${subject}`
