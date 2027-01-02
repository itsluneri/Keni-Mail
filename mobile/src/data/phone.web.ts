import type { Phone } from './core.ts'

/** A browser can’t talk to mail servers, so there it only shows the start. */
export const phone: (() => Promise<Phone>) | null = null
