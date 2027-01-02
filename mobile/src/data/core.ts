import type * as T from '../../../src/shared/types.ts'
import type { InviteCard } from '../../../src/shared/types.ts'

/** What engine/dist/engine.js has in it, as far as the app uses it. Made by scripts/engine.js. */
export type Core = {
  start(given: Given): Promise<{ api: T.EngineApi; newId(): string; close(): Promise<void> }>
  adopt(given: Given, accounts: object[], settings: Partial<T.Settings>): Promise<number>
  replyDraft(
    from: Pick<T.Account, 'id' | 'email' | 'signature'> & { aliases?: T.Alias[] },
    thread: T.Thread,
    message: T.Message,
    all: boolean,
    carried: { html: string; left: string[]; date: string },
  ): T.Draft
  forwardDraft(
    from: Pick<T.Account, 'id' | 'email' | 'signature'>,
    message: T.Message,
    carried: { html: string; left: string[]; date: string },
  ): T.Draft
  bodyHtml(html: string, signature: string): string
  textToHtml(text: string): string
  htmlToText(html: string): string
  hasLeft(left: number, last: number): boolean
  SIGNATURE: string
}

export type Given = {
  platform: object
  dir: string
  encrypt(text: string): Promise<string>
  decrypt(text: string): Promise<string>
  openExternal(url: string): void
  openPath(path: string): Promise<void>
  emit(event: T.EngineEvent): void
}

/** What the phone itself gives to it, and some things only the app needs. */
export type Phone = {
  core: Core
  given: Omit<Given, 'emit' | 'openExternal'>
  openUrl(url: string): void
  /** Puts a copy of a picked file where it stays until the mail is sent. */
  carry(uri: string, folder: string, name: string): Promise<{ path: string; size: number }>
  /** Where a file is that the engine has put somewhere. */
  uri(path: string): string
  fetchPicture(address: string): Promise<string>
  keep(files: { path: string; name: string; type: string }[]): Promise<boolean>
  folder(name: string): string
}

export type { T, InviteCard }
