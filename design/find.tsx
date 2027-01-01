import { match } from './match.tsx'
import './find.css'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as Key,
} from 'react'
import { ui } from './desk.ts'
import {
  enter,
  glide,
  look,
  restoreFilters,
  searchMotion,
  settle,
  vanish,
  type Way,
} from './find-motion.ts'
import { deedOf } from './keymap.ts'
import { DAYS as DATES, type Query } from './mails.ts'
import { MOVE } from './motion.ts'
import { Sign, type SignName } from './signs.tsx'
import { source } from './source.ts'

type Value = { name: string; more?: string }

const people = (): Value[] =>
  source.people().map(({ name, address }) => ({ name: name || address, more: address }))
const DAYS: Value[] = Object.entries(DATES).map(([name, day]) => ({
  name,
  more: day.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
}))

/** The filters of Keni Mail's search. `word` is what one types for it, one without values is just on or off. */
type Filter = { word: string; label: string; icon: SignName; values?: () => Value[] }

const FILTERS: Filter[] = [
  { word: 'is:unread', label: 'Unread', icon: 'unread' },
  { word: 'is:starred', label: 'Starred', icon: 'starred' },
  { word: 'has:attachment', label: 'With files', icon: 'files' },
  { word: 'from:', label: 'From someone', icon: 'from', values: people },
  { word: 'to:', label: 'To someone', icon: 'to', values: people },
  { word: 'larger:5mb', label: 'With big files', icon: 'big' },
  { word: 'after:', label: 'After a date', icon: 'date', values: () => DAYS },
  { word: 'before:', label: 'Before a date', icon: 'date', values: () => DAYS },
  { word: 'subject:', label: 'In the subject', icon: 'subject', values: () => [] },
]

/** What stands in the bar. The last one can still wait for its value. */
type Tag = { id: number; filter: Filter; value?: string }

/** Something to pick: a filter, a value, both at once, or just the typed words. */
type Pick = { filter?: Filter; value?: string; more?: string }

const same = ({ filter, value }: Pick) => `${filter?.word ?? ''} ${value ?? ''}`
const waits = (tag: Tag | undefined) => !!tag?.filter.values && tag.value === undefined

function picksFor(waiting: Tag | undefined, typed: string): Pick[] {
  const word = typed.trim().toLowerCase()
  const fits = (text: string) => ` ${text.toLowerCase()}`.includes(` ${word}`)
  if (waiting) {
    const found = waiting.filter.values!()
      .filter(({ name }) => fits(name))
      .slice(0, 7)
    if (!found.length && word) found.push({ name: typed.trim() })
    return found.map(({ name, more }) => ({ value: name, more }))
  }
  if (!word) return FILTERS.map((filter) => ({ filter }))
  const from = FILTERS.find((f) => f.word === 'from:')!
  // Enter searches for what was typed, everything else is a suggestion.
  return [
    { value: typed.trim() },
    ...FILTERS.filter((f) => fits(f.label) || f.word.startsWith(word)).map((filter) => ({
      filter,
    })),
    ...people()
      .filter(({ name }) => fits(name))
      .slice(0, 5)
      .map(({ name, more }) => ({
        filter: from,
        value: name,
        more,
      })),
  ]
}

let ids = 0

/** An icon that opens into a bar with the filters. A click anywhere else hides it, what you typed stays. */
export function Find({
  search,
  over,
  ask,
}: {
  search: (query: Query | undefined) => void
  /** Counts up when somebody goes to a mailbox. Then the search is over. */
  over: number
  /** Somebody wants to see all mails of one person. */
  ask?: { who: string } | undefined
}) {
  const [open, setOpen] = useState(false)
  const [tags, setTags] = useState<Tag[]>([])
  const [text, setText] = useState('')
  const [at, setAt] = useState(-1)
  const [size, setSize] = useState({ tall: 0, bar: 40, keep: 0, ends: 0 })
  // Folding up to the circle first, and only then empty.
  const [clearing, setClearing] = useState(false)
  const motion = useRef<ReturnType<typeof searchMotion>>(undefined)
  const panel = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const previous = useRef<HTMLDivElement>(null)
  // How the next list comes in, where the bar's content stood, and from where the new tag comes.
  const way = useRef<Way>('open')
  const stood = useRef(new Map<Element, DOMRect>())
  const start = useRef<DOMRect>(undefined)

  const last = tags.at(-1)
  const waiting = waits(last) ? last : undefined
  const grid = !waiting && !text.trim()
  const full = tags.length > 0 || !!text.trim()
  const kept = full && !clearing
  const picks = picksFor(waiting, text)
  const view = waiting ? waiting.filter.word : grid ? 'grid' : 'typed'

  useEffect(() => {
    if (!over) return
    show(false)
    setClearing(full)
  }, [over])

  useEffect(() => {
    if (!ask) return
    const from = FILTERS.find((f) => f.word === 'from:')!
    setClearing(false)
    setText('')
    setTags([{ id: ids++, filter: from, value: ask.who }])
  }, [ask])

  // The list below follows while you type.
  useEffect(() => {
    const ready = tags.filter((tag) => !waits(tag))
    search(
      kept && (ready.length || text.trim())
        ? {
            text: waiting ? '' : text.trim(),
            tags: ready.map(({ filter, value }) => ({ word: filter.word, value })),
          }
        : undefined,
    )
  }, [tags, text, kept])

  const empty = () => {
    setClearing(false)
    setTags([])
    setText('')
    setAt(-1)
  }

  const show = (next: boolean) => {
    if (clearing) empty()
    setOpen(next)
  }

  const clear = () => {
    if (!open) return setClearing(true)
    setAt(-1)
    if (!waiting) way.current = 'type'
    line.current!.querySelectorAll<HTMLElement>('[data-tag]').forEach(vanish)
    change([], waiting ? 'back' : 'stay')
  }

  /** What is in the bar changes, and with it maybe the list below. */
  const change = (next: Tag[], how: 'on' | 'back' | 'stay', typed = '', picked?: Element) => {
    stood.current = look(line.current!)
    start.current = picked?.querySelector('[data-flies]')?.getBoundingClientRect()
    if (how !== 'stay') {
      way.current = how
      setAt(how === 'on' ? 0 : -1)
    }
    setTags(next)
    setText(typed)
  }

  const remove = (tag: Tag) => {
    const nth = tags.indexOf(tag)
    vanish(line.current!.querySelectorAll<HTMLElement>('[data-tag]')[nth]!)
    change(
      tags.filter((other) => other !== tag),
      waits(tag) ? 'back' : 'stay',
    )
  }

  const pick = ({ filter, value }: Pick, element?: Element) => {
    if (waiting) {
      const full = { ...waiting, value }
      return change([...tags.slice(0, -1), full], 'back', '', element)
    }
    if (!filter) return show(false)
    const already = !filter.values && tags.find((tag) => tag.filter === filter)
    if (already) return remove(already)
    const tag = { id: ids++, filter, value }
    change([...tags, tag], waits(tag) ? 'on' : grid ? 'stay' : 'back', '', element)
  }

  const type = (typed: string) => {
    const [, word = '', rest = ''] = /^(\w+:)\s*(.*)$/.exec(typed) ?? []
    const filter = FILTERS.find((f) => f.values && f.word === word.toLowerCase())
    if (!waiting && filter) return change([...tags, { id: ids++, filter }], 'on', rest)
    way.current = 'type'
    setText(typed)
    setAt(typed.trim() || waiting ? 0 : -1)
  }

  const press = (e: Key) => {
    const columns = grid ? getComputedStyle(list.current!).gridTemplateColumns.split(' ').length : 1
    const steps: Record<string, number> = { ArrowDown: columns, ArrowUp: -columns }
    if (grid) Object.assign(steps, { ArrowRight: 1, ArrowLeft: -1 })
    const step = steps[e.key]
    if (step && picks.length) {
      e.preventDefault()
      setAt(at < 0 ? 0 : (at + step + picks.length) % picks.length)
    } else if (e.key === 'Escape') {
      show(false)
      setClearing(full)
    } else if (e.key === 'Enter' && picks[at]) pick(picks[at], list.current!.children[at])
    else if (e.key === 'Enter' && full) show(false)
    else if (e.key === 'Backspace' && !text && last) remove(last)
  }

  // More people than one knows from the start are looked up by what is typed.
  const [, setMet] = useState(0)
  useEffect(() => {
    const word = text.trim().toLowerCase()
    if (!open || word.length < 2) return
    let live = true
    void Promise.resolve(source.find(word)).then(
      () => live && setMet((n) => n + 1),
      () => {},
    )
    return () => {
      live = false
    }
  }, [open, text])

  // Before anything is drawn: the size of the card, and everything that moves.
  const shown = picks.map(same).join('\n')
  useLayoutEffect(() => {
    const tall = inner.current!.offsetHeight
    const bar = line.current!.offsetHeight
    // Folded up it is as wide as what is in the first line, up to a point.
    const wide = inner.current!.offsetWidth
    const first = Array.from(line.current!.querySelectorAll<HTMLElement>('[data-tag]')).filter(
      (tag) => tag.offsetTop < 20,
    )
    const begin = first.length ? first.at(-1)!.offsetLeft + first.at(-1)!.offsetWidth + 6 : 38
    const pen = document.createElement('canvas').getContext('2d')!
    pen.font = getComputedStyle(field.current!).font
    const typed = field.current!.offsetTop < 20 ? pen.measureText(text).width : 0
    const needs = begin + typed + 34
    const px = Math.min(needs, innerWidth > 1180 ? 440 : innerWidth > 900 ? 260 : 130)
    const keep = kept ? (px - 30) / (wide - 30) : 0
    // Only what is cut off fades out in front of the clear button.
    const ends = needs > px ? px - 50 : px
    setSize((was) =>
      was.tall === tall && was.bar === bar && was.keep === keep && (!kept || was.ends === ends)
        ? was
        : { tall, bar, keep, ends: kept ? ends : was.ends },
    )
  }, [shown, view, tags, text, kept])

  useEffect(() => {
    if (!clearing) return
    const done = setTimeout(empty, MOVE.duration)
    return () => clearTimeout(done)
  }, [clearing])

  useLayoutEffect(() => {
    motion.current = searchMotion(panel.current!)
    return motion.current.finish
  }, [])

  useLayoutEffect(() => {
    motion.current!.show(open, list.current!)
  }, [open])

  useLayoutEffect(() => {
    const old = previous.current
    previous.current = list.current
    if (!open) return
    if (way.current === 'type' && grid && old) return restoreFilters(list.current!, old)
    enter(list.current!, way.current)
  }, [view])

  useLayoutEffect(() => {
    settle(line.current!, stood.current)
    const newest = line.current!.querySelector('[data-tag]:nth-last-child(1 of [data-tag])')
    if (start.current && newest) {
      const known = stood.current.has(newest)
      glide(known ? newest.querySelector('[data-value]')! : newest, start.current)
    }
    stood.current = new Map()
    start.current = undefined
  }, [tags])

  useEffect(() => {
    way.current = 'open'
    // Without scrolling to it, nothing may move but the card.
    if (open) field.current?.focus({ preventScroll: true })
    else field.current?.blur()
  }, [open])

  useEffect(() => {
    const slash = (e: KeyboardEvent) => {
      if (deedOf(e) !== 'search' || ui.get().panel || ui.get().finder) return
      e.preventDefault()
      show(true)
    }
    addEventListener('keydown', slash)
    return () => removeEventListener('keydown', slash)
  }, [clearing])

  const chips = tags.map((tag) => (
    <button
      key={tag.id}
      type="button"
      className="tag"
      data-tag
      aria-label={`Remove ${tag.filter.label} ${tag.value ?? ''}`}
      onClick={() => remove(tag)}
    >
      <span className="tag-back" />
      <Sign name={tag.filter.icon} size={16} />
      {tag.filter.values ? <i>{tag.filter.word}</i> : <b>{tag.filter.label}</b>}
      {tag.value && <b data-value>{tag.value}</b>}
    </button>
  ))
  const controls = (
    <>
      <button
        type="button"
        className="tab only-icon"
        aria-label="Search"
        aria-expanded={open}
        onClick={() => show(!open)}
      >
        <Sign name="search" size={16} />
      </button>
      <button
        type="button"
        className="tab only-icon find-clear"
        aria-label="Clear the search"
        onClick={clear}
      >
        <Sign name="close" size={14} />
      </button>
    </>
  )

  return (
    <div
      ref={panel}
      className="find"
      data-open={open || undefined}
      data-full={full || undefined}
      data-kept={kept || undefined}
      style={
        {
          '--tall': `${size.tall}px`,
          '--bar': `${size.bar}px`,
          '--keep': size.keep,
          '--ends': `${size.ends}px`,
        } as CSSProperties
      }
      onBlur={(e) => {
        // Going to another program is not a click somewhere else.
        if (document.activeElement === field.current) return
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
      onMouseDown={(e) => {
        // A click inside never takes the cursor out of the field, only one outside does.
        if (e.target !== field.current) e.preventDefault()
      }}
    >
      <div
        className="find-origin"
        inert={open}
        onClick={(e) => {
          if (e.target === e.currentTarget) show(true)
        }}
      >
        {controls}
        {full && (
          <div className="find-line" inert>
            {chips}
            <span>{text}</span>
          </div>
        )}
      </div>
      <div className="find-card" inert={!open}>
        <div className="find-shade" />
        <div className="find-face">
          {controls}
          <div className="find-inner" ref={inner}>
            <div className="find-line" ref={line}>
              {chips}
              <input
                ref={field}
                value={text}
                placeholder={tags.length ? '' : 'Search'}
                aria-label="Search"
                spellCheck={false}
                onChange={(e) => type(e.target.value)}
                onKeyDown={press}
              />
            </div>
            <div className="find-lists">
              <div
                key={view}
                className={grid ? 'find-grid' : 'find-rows'}
                ref={list}
                onPointerLeave={() => grid && setAt(-1)}
              >
                {picks.map((row, i) => (
                  <button
                    key={!row.filter && !waiting ? 'query' : same(row)}
                    type="button"
                    tabIndex={-1}
                    data-on={i === at || undefined}
                    data-picked={
                      tags.some((tag) => !tag.filter.values && tag.filter === row.filter) ||
                      undefined
                    }
                    onPointerMove={() => setAt(i)}
                    onClick={(e) => pick(row, e.currentTarget)}
                  >
                    {row.filter && (
                      <span data-flies>
                        <Sign name={row.filter.icon} size={16} />
                        {row.value ? row.filter.word : <b>{match(row.filter.label, text)}</b>}
                      </span>
                    )}
                    {row.value && (row.filter || waiting) && (
                      <b data-flies={!row.filter || undefined}>{match(row.value, text)}</b>
                    )}
                    {row.value && !row.filter && !waiting && <b>Search for “{row.value}”</b>}
                    {row.more && <small>{row.more}</small>}
                  </button>
                ))}
                {!picks.length && <p>Type a word from the subject</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
