import iconv from 'iconv-lite'
import { FREE } from '../../src/shared/shop.ts'
import { createEngine, type EngineDeps } from '../../src/engine/engine.ts'
import { Store } from '../../src/engine/db.ts'
import type { Alias, EngineApi, Settings, Server } from '../../src/shared/types.ts'
import { setDecoder } from './globals.ts'
import { setPlatform, type Platform } from './platform.ts'
import { join } from './node/path.ts'

export { replyDraft, forwardDraft, blankDraft, bodyHtml, SIGNATURE } from '../../src/shared/draft.ts'
export { textToHtml } from '../../src/shared/escape.ts'
export { hasLeft } from '../../src/shared/leave.ts'
export { htmlToText } from '../../src/engine/text.ts'
export { readMailto } from '../../src/engine/leave.ts'
export type { Files, Platform, Wire } from './platform.ts'
export type * from '../../src/shared/types.ts'
export type { Invite } from '../../src/shared/invite.ts'

setDecoder(iconv as never)

/** An account the way the computer hands it over. */
export type Handed = {
  email: string
  name: string
  provider: string
  auth: 'password' | 'oauth'
  username: string
  signature: string
  aliases: Alias[]
  imap: Server
  smtp: Server
  secret: object
}

export type Given = Pick<
  EngineDeps,
  'dir' | 'encrypt' | 'decrypt' | 'openExternal' | 'openPath' | 'emit'
> & { platform: Platform }

export type Engine = { api: EngineApi; newId(): string; close(): Promise<void> }

/** What the desktop keeps of a mailbox is too much for a phone. The rest comes while one scrolls. */
const PACE = { page: 40, backfill: { inbox: 300, sent: 80, archive: 80 } }

/** Starts the mail engine of the desktop app on this phone. */
export async function start({ platform, ...deps }: Given): Promise<Engine> {
  setPlatform(platform)
  // The phone app is free, only the one for computers wants a license.
  return createEngine({ ...deps, calm: 0, shop: FREE, pace: PACE }) as Promise<Engine>
}

/**
 * Takes over accounts and settings from the computer, while the engine doesn’t run. Accounts that are
 * here already get the sign-in of the computer. Says how many are new.
 */
export async function adopt(
  { platform, dir, encrypt }: Given,
  accounts: Handed[],
  settings: Partial<Settings>,
) {
  setPlatform(platform)
  platform.files.folder(dir)
  const sealed = await Promise.all(accounts.map((one) => encrypt(JSON.stringify(one.secret))))
  const store = new Store(join(dir, 'mail.db'))
  try {
    let fresh = 0
    accounts.forEach((one, n) => {
      const here = store.accounts().find((each) => each.email === one.email.toLowerCase())
      const secret = sealed[n]!
      const id =
        here?.id ??
        store.addAccount({
          email: one.email.toLowerCase(),
          name: one.name,
          provider: one.provider as never,
          auth: one.auth,
          username: one.username,
          secret,
          imap: one.imap,
          smtp: one.smtp,
        })
      if (!here) fresh++
      store.updateAccount(id, {
        name: one.name,
        signature: one.signature,
        aliases: one.aliases,
        secret,
      })
    })
    store.setSettings(settings)
    return fresh
  } finally {
    store.close()
  }
}
