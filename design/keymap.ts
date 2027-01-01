import { settings } from './settings.ts'

/** Everything a key can do, in words, and the key it has until somebody picks another one. */
const DEEDS = {
  finder: ['Do anything', 'Ctrl K'],
  write: ['Write a mail', 'C'],
  search: ['Search', '/'],
  ask: ['Ask AI', 'Ctrl J'],
  undo: ['Undo, also a sent mail', 'Z'],
  settings: ['Settings', 'Ctrl ,'],
  keys: ['Shortcuts', '?'],
  next: ['Next mail', 'J'],
  last: ['Previous mail', 'K'],
  pick: ['Select', 'X'],
  all: ['Select all', 'Ctrl A'],
  seen: ['Mark all as read', 'Shift U'],
  reply: ['Reply', 'R'],
  everyone: ['Reply all', 'A'],
  forward: ['Forward', 'F'],
  suggest: ['Suggest a reply', 'I'],
  archive: ['Archive or bring back', 'E'],
  trash: ['Trash', '#'],
  spam: ['Spam', '!'],
  snooze: ['Snooze', 'H'],
  star: ['Star', 'S'],
  unread: ['Read or unread', 'U'],
  move: ['Move to', 'V'],
  label: ['Label', 'L'],
  done: ['Done', 'D'],
  mute: ['Mute', 'M'],
  wait: ['Wait for an answer', 'W'],
  beside: ['List next to the mail', 'B'],
  window: ['Open in its own window', 'Shift O'],
  print: ['Print', 'Ctrl P'],
  send: ['Send', 'Ctrl Enter'],
} as const satisfies Record<string, readonly [string, string]>

export type Deed = keyof typeof DEEDS
const ALL = Object.keys(DEEDS) as Deed[]

export const wordsOf = (deed: Deed) => DEEDS[deed][0]
/** The key it has right now. One can also take it away, then it is empty. */
export const keyOf = (deed: Deed): string => settings.get().keymap[deed] ?? DEEDS[deed][1]
export const isOwn = (deed: Deed) => keyOf(deed) !== DEEDS[deed][1]
export const usual = (deed: Deed): string => DEEDS[deed][1]
/** Who has this key. */
export const ownerOfKey = (key: string) => ALL.find((deed) => keyOf(deed) === key)

/** Gives a few of them other keys. Those that get their usual one back aren't remembered. */
export function saveKeys(keys: Partial<Record<Deed, string>>) {
  const all = { ...settings.get().keymap, ...keys }
  settings.save({
    keymap: Object.fromEntries(
      Object.entries(all).filter(([deed, key]) => key !== DEEDS[deed as Deed][1]),
    ),
  })
}

const NAMES: Record<string, string> = {
  ' ': 'Space',
  Escape: 'Esc',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
}
const HOLDS = /^(Control|Shift|Alt|AltGraph|Meta|CapsLock|NumLock|Dead|Process|Unidentified|Fn)$/

/** What somebody has pressed, the way it is written: “E”, “Shift U”, “Ctrl K” or “#”. */
export function nameOfKey(e: KeyboardEvent) {
  const { key } = e
  if (HOLDS.test(key)) return ''
  const single = key.length === 1 && key !== ' '
  const letter = single && key.toLowerCase() !== key.toUpperCase()
  // On many keyboards signs like @ need a key that says it is Ctrl and Alt at once.
  const sign = e.getModifierState('AltGraph')
  return [
    (e.ctrlKey || e.metaKey) && !sign && 'Ctrl',
    e.altKey && !sign && 'Alt',
    // “#” says already that Shift was held for it.
    e.shiftKey && (letter || !single) && 'Shift',
    single ? key.toUpperCase() : (NAMES[key] ?? key),
  ]
    .filter(Boolean)
    .join(' ')
}

const MAC = /Mac/.test(navigator.userAgent)
const SIGNS: Record<string, string> = { Ctrl: '⌘', Alt: '⌥', Shift: '⇧' }
/** A key the way it stands on this keyboard. */
export const written = (key: string) =>
  MAC
    ? key
        .split(' ')
        .map((one) => SIGNS[one] ?? one)
        .join('')
    : key
/** What stands behind the words for it in a menu or a tip. Without a key there is nothing. */
export const hintOf = (deed: Deed) => written(keyOf(deed))

/** These always do the same: they open, close, go up and down, or edit what one writes. */
const FIXED =
  /^(Shift )?(Esc|Enter|Tab|Space|Delete|Backspace|[↑↓←→]|\d)$|^Ctrl ([CVXZ\d]|Tab|Enter)$/
export const isFixed = (key: string, deed: Deed) =>
  FIXED.test(key) && !(deed === 'send' && key === 'Ctrl Enter')

export const isTyping = (e: Event) =>
  e.target instanceof Element && !!e.target.closest('input, textarea, [contenteditable]')

/** What the key somebody pressed is for. While one types, only keys with Ctrl or Alt do anything. */
export function deedOf(e: KeyboardEvent) {
  const key = nameOfKey(e)
  if (!key || (isTyping(e) && !/^(Ctrl|Alt) /.test(key))) return undefined
  return ownerOfKey(key)
}
