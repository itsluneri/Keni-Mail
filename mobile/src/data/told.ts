import { spaced } from './sense.ts'
import type { ThreadRow } from './types.ts'

/** So much fits into one line of a notification on most phones. */
const LINE = 44

/** Newsletters fill the start of their text with signs that nobody sees. */
const UNSEEN =
  /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g

/** One line of it, and no more. It ends between two words if it can. */
export function line(text: string, most = LINE) {
  const plain = text.replace(UNSEEN, '').replace(/\s+/g, ' ').trim()
  const all = [...plain]
  if (all.length <= most) return plain
  const cut = all.slice(0, most - 1).join('')
  const word = cut.lastIndexOf(' ')
  return `${cut.slice(0, word > most / 2 ? word : undefined).replace(/[\s.,;:!?–-]+$/, '')}…`
}

/**
 * What a notification says about a mail: who wrote, what it is about, and one short line of it. Never more, also not
 * when somebody pulls it open, because others can see it too.
 */
export function toldOf(
  row: Pick<ThreadRow, 'sender' | 'subject' | 'snippet' | 'code' | 'verdict'>,
): { title: string; body: string } {
  const sender = line(row.sender)
  // Nothing of what somebody like that wrote, only that one should look twice.
  if (row.verdict !== 'ok')
    return {
      title: sender,
      body: `${line(row.subject, 80)}\n${row.verdict === 'danger' ? 'Be careful with this mail' : 'This looks like spam'}`,
    }
  if (row.code) return { title: `${spaced(row.code)} is your code`, body: sender }
  const more = line(row.snippet)
  return { title: sender, body: [line(row.subject, 80), more].filter(Boolean).join('\n') }
}
