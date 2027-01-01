import './keys.css'
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes } from 'react'
import { Glides } from './glides.tsx'
import {
  isFixed,
  isOwn,
  keyOf,
  nameOfKey,
  ownerOfKey,
  saveKeys,
  usual,
  wordsOf,
  written,
  type Deed,
} from './keymap.ts'
import { FADE, MOVE, still } from './motion.ts'
import { settings } from './settings.ts'
import { Sign } from './signs.tsx'

/** One can give it another key, or it always has the same ones. */
type Row = Deed | readonly [label: string, ...keys: string[]]

/** Sorted by when one needs them. */
const GROUPS: [title: string, rows: Row[]][] = [
  [
    'Everywhere',
    [
      'finder',
      'write',
      'search',
      'ask',
      'undo',
      'settings',
      'keys',
      ['Go to a mailbox', '1', 'to', '9'],
      ['Go to an account', 'Ctrl 1', 'to', 'Ctrl 9'],
    ],
  ],
  ['In the list', ['next', 'last', ['Open', 'Enter'], 'pick', 'all', 'seen', ['Let go', 'Esc']]],
  [
    'With a mail',
    [
      'reply',
      'everyone',
      'forward',
      'suggest',
      'archive',
      'trash',
      'spam',
      'snooze',
      'star',
      'unread',
      'move',
      'label',
      'done',
      'mute',
      'wait',
      'beside',
      'window',
      'print',
      ['Back', 'Esc'],
    ],
  ],
  ['While you write', ['send', ['Close and keep it', 'Esc']]],
]

/** The keys the way they look on a keyboard. */
export const Caps = ({ of }: { of: string }) => (
  <span className="caps">
    {of.split(' ').map((one) => (
      <kbd key={one}>{written(one)}</kbd>
    ))}
  </span>
)

/** One waits for its new key, or has been given one that somebody else has. */
type Asked = {
  deed: Deed
  /** What is held down so far. */
  held?: string
  key?: string
  by?: Deed
  /** This one can't be given away. */
  no?: string
}

/** The button with the key on it. What stands on it changes, and its card grows or shrinks along with that. */
function KeySet({
  shows,
  children,
  ...rest
}: { shows: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const box = useRef<HTMLButtonElement>(null)
  const wide = useRef(0)
  useLayoutEffect(() => {
    const it = box.current!
    const was = wide.current
    wide.current = it.offsetWidth
    if (!was || still()) return
    const by = wide.current - was
    if (by) it.animate({ left: [`${by}px`, '0px'] }, { ...MOVE, pseudoElement: '::before' })
    it.firstElementChild?.animate({ opacity: [0, 1] }, FADE)
  }, [shows])
  return (
    <button ref={box} type="button" className="key-set" {...rest}>
      {children}
    </button>
  )
}

/** All shortcuts. A click on a key, and the next one that is pressed takes its place. */
export function KeysPage() {
  const { keymap } = settings.use()
  const [text, setText] = useState('')
  const [asked, setAsked] = useState<Asked>()
  const page = useRef<HTMLDivElement>(null)

  const give = (deed: Deed, key: string) => {
    const by = key ? ownerOfKey(key) : undefined
    if (by && by !== deed) return setAsked({ deed, key, by })
    saveKeys({ [deed]: key })
    setAsked(undefined)
  }
  const waits = asked && !asked.by ? asked.deed : undefined
  useEffect(() => {
    if (!waits) return
    const down = (e: KeyboardEvent) => {
      // Nothing else may answer to it right now.
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape') return setAsked(undefined)
      if (e.key === 'Backspace' || e.key === 'Delete') return give(waits, '')
      const key = nameOfKey(e)
      if (key) return isFixed(key, waits) ? setAsked({ deed: waits, no: key }) : give(waits, key)
      const held = [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey && 'Alt', e.shiftKey && 'Shift']
      setAsked({ deed: waits, held: held.filter(Boolean).join(' ') })
    }
    const up = () => setAsked((now) => (now?.held ? { deed: now.deed } : now))
    addEventListener('keydown', down, true)
    addEventListener('keyup', up, true)
    return () => {
      removeEventListener('keydown', down, true)
      removeEventListener('keyup', up, true)
    }
  }, [waits])
  // A click anywhere else means never mind.
  useEffect(() => {
    if (!asked) return
    const press = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.key[data-asked], .key-note')) setAsked(undefined)
    }
    addEventListener('pointerdown', press, true)
    return () => removeEventListener('pointerdown', press, true)
  }, [asked])

  const query = text.trim().toLowerCase()
  const fits = (row: Row) => {
    const own = typeof row === 'string'
    const [label, ...keys] = own ? [wordsOf(row), keyOf(row)] : row
    return (
      ` ${label.toLowerCase()}`.includes(` ${query}`) ||
      keys.some((one) => one.toLowerCase() === query)
    )
  }
  const groups = GROUPS.map(([title, rows]) => [title, rows.filter(fits)] as const).filter(
    ([, rows]) => rows.length,
  )
  const words = (deed: Deed) => `“${wordsOf(deed)}”`

  const line = (row: Row) => {
    if (typeof row !== 'string') {
      const [label, ...keys] = row
      return (
        <div key={label} className="key">
          <span>{label}</span>
          <span className="key-same">
            {keys.map((one) => (one === 'to' ? ' to ' : <Caps key={one} of={one} />))}
          </span>
        </div>
      )
    }
    const mine = asked?.deed === row ? asked : undefined
    const key = keyOf(row)
    return [
      <div key={row} className="key" data-asked={!!mine || undefined}>
        <span>{wordsOf(row)}</span>
        {isOwn(row) && !mine && (
          <button
            type="button"
            className="tab only-icon"
            data-tip={`Back to ${written(usual(row))}`}
            aria-label={`Give ${words(row)} its usual key back`}
            onClick={() => give(row, usual(row))}
          >
            <Sign name="undo" size={14} />
          </button>
        )}
        <KeySet
          shows={mine ? `${mine.held} ${mine.key}` : key}
          aria-label={`${wordsOf(row)}: ${key || 'no key'}. Change it`}
          onClick={() => setAsked(mine ? undefined : { deed: row })}
        >
          {mine?.key ? (
            <Caps of={mine.key} />
          ) : mine ? (
            <em>{mine.held ? `${written(mine.held)} and…` : 'Press a key'}</em>
          ) : key ? (
            <Caps of={key} />
          ) : (
            <i>No key</i>
          )}
        </KeySet>
      </div>,
      mine && (
        <div key={`${row} note`} className="key-note">
          {mine.by ? (
            <>
              <span>
                {written(mine.key!)} is {words(mine.by)} right now
              </span>
              <button type="button" className="tab" onClick={() => setAsked(undefined)}>
                Leave it
              </button>
              <button
                type="button"
                className="pill"
                onClick={() => {
                  saveKeys({ [row]: mine.key!, [mine.by!]: key })
                  setAsked(undefined)
                }}
              >
                {key ? 'Swap them' : 'Take it'}
              </button>
            </>
          ) : (
            <span>
              {mine.no
                ? `${written(mine.no)} always does the same, take another one`
                : 'Backspace takes the key away, Esc leaves it'}
            </span>
          )}
        </div>
      ),
    ]
  }

  return (
    <div ref={page} className="keys">
      <label className="keys-find">
        <Sign name="search" size={14} />
        <input
          className="input"
          placeholder="Find one by its name or its key"
          aria-label="Find a shortcut"
          spellCheck={false}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {groups.map(([title, rows]) => (
        <section key={title}>
          <h3 className="topic">{title}</h3>
          <Glides of={`${asked?.deed} ${rows.length}`}>{rows.map(line)}</Glides>
        </section>
      ))}
      {!groups.length && <p className="help">There is no shortcut like that.</p>}
      {Object.keys(keymap).length > 0 && (
        <button type="button" className="tab" onClick={() => settings.save({ keymap: {} })}>
          <Sign name="undo" size={16} />
          All back to the usual ones
        </button>
      )}
    </div>
  )
}
