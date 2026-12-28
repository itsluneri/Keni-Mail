import { existsSync, renameSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'

/** What the app was called until 28 December 2026. */
export const BEFORE = 'Mono Mail'

/**
 * Brings the mail and accounts along from the old name, once. Says which folder to use.
 * The folder moves as a whole, because the key to the passwords is in it too.
 */
export function bringAlong(apps: string, name: string) {
  const home = join(apps, name)
  const old = join(apps, BEFORE)
  if (existsSync(join(home, 'mail')) || !existsSync(join(old, 'mail'))) return home
  try {
    // Only works on an empty folder, so nothing gets lost.
    if (existsSync(home)) rmdirSync(home)
    renameSync(old, home)
    return home
  } catch {
    // The old app is still open, so this stays with its folder and tries again next time.
    return old
  }
}
