import type { Phone } from './core.ts'
import type { Installer } from './phone.ts'

/** A browser can’t talk to mail servers, so there it only shows the start. */
export const phone: (() => Promise<Phone>) | null = null
export const updates: Installer | null = null
export const mailApp = async () => null
export const aboutApp = async () => {}
