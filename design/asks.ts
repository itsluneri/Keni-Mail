import { desk, ui } from './desk.ts'
import type { Mail } from './mails.ts'
import { source } from './source.ts'
import { store } from './store.ts'

/** One question, or one answer with the mails it is about. */
export type Said = {
  id: number
  mine?: boolean
  text: string
  /** What stands behind its sender: what it is about, or what one has to do. */
  mails?: { id: string; says: string; who?: string }[]
  /** A reply that is ready to be opened, and the mail it is for. */
  reply?: { to: string; words: string }
  /** A draft it has written. */
  draft?: string
  /** It didn't work, and why. */
  failed?: string
  /** What one might want to ask next. */
  next?: string[]
}

/** `doing` is what it is busy with, in a few words. */
export const talk = store<{ lines: Said[]; busy: boolean; doing?: string }>({
  lines: [],
  busy: false,
})

/** One word comes so many milliseconds after the other. */
export const BEAT = 26

export const first = (mail: Mail) => mail.who.split(' ')[0]!

/** Asks next to the mails, and brings that up if it isn't there. */
export function ask(text: string, about = desk.reading()) {
  if (!text.trim() || talk.get().busy) return
  ui.save({ asks: true })
  source.ask(text, about)
}
export const stop = () => {
  if (talk.get().busy) source.stop()
}
export const forget = () => source.forget()
