import type { Deed } from './keymap.ts'
import type { Said } from './list.tsx'
import type { Mail } from './mails.ts'
import type { Draft } from '../src/shared/types.ts'
import { store } from './store.ts'

export type Tab = 'general' | 'view' | 'accounts' | 'mail' | 'keys' | 'ai' | 'phone'

/** What lies over the page right now. */
export const ui = store<{
  panel:
    | { name: 'settings'; tab?: Tab; inside?: string }
    /** With `back` it was opened from the settings, and goes back there. `why` is what somebody wanted to write
        and couldn’t without an account. */
    | {
        name: 'add'
        step?: 'new'
        kind?: string
        back?: true
        why?: 'new' | 'support'
        /** The one that gets a mailbox of its own. */
        address?: string
      }
    /** The code for the phone. */
    | { name: 'sync' }
    /** Makes a mailbox, or changes the one with this id. With `back` it goes back to the settings. */
    | { name: 'box'; id?: number; back?: true }
    /** Everything that’s new. */
    | { name: 'news' }
    | undefined
  /** Do anything by typing it. */
  finder: boolean
  /** The AI stands next to the mails. */
  asks: boolean
  /** The first start. */
  welcome: boolean
}>({
  panel: undefined,
  finder: false,
  asks: false,
  welcome: !localStorage.getItem('keni welcomed') && !location.search.includes('own='),
})

export const openSettings = (tab?: Tab, inside?: string) =>
  ui.save({ panel: { name: 'settings', ...(tab && { tab }), ...(inside && { inside }) } })

/** The mail that is open, for whoever wants to know when that changes. */
export const opened = store<{ id: string | undefined }>({ id: undefined })

/** What the parts of the page ask each other for. Whoever can do it puts it in here. */
export const desk = {} as {
  say: (said: Said) => void
  /** Every mail there is. */
  all: () => Mail[]
  write: (how: 'new' | 'support') => void
  toggleWrite: () => void
  /** Opens a mail that somebody has begun somewhere else, or a draft. */
  compose: (patch: Partial<Draft>) => void
  /** The mail that is open. */
  reading: () => Mail | undefined
  /** All that are meant right now: the open one, the picked ones, or the one you are on. */
  mails: () => Mail[]
  open: (id: string) => void
  /** The same as pressing the key for it. */
  does: (deed: Deed) => void
  /** Changes some mails, and says so with a way back. */
  set: (ids: string[], patch: Partial<Mail>, said?: string) => void
  /** Deletes some for good. */
  drop: (ids: string[]) => void
  /** Opens an answer with these words in it. */
  answer: (id: string, words: string) => void
  go: (box: string) => void
  /** The mailboxes one has chosen, in their order. */
  boxes: () => string[]
  account: (address: string) => void
  /** Searches for all mails of somebody. */
  find: (who: string) => void
  sync: () => void
  /** Shows a notification, to see whether they work. */
  test: () => void
}
