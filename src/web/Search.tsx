import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Address } from '../shared/types.ts'
import { Avatar, siteFor } from './Avatar.tsx'
import { engine } from './engine.ts'
import { count, nameOf } from './format.ts'
import { Icon, type IconName } from './icons.tsx'
import { Shift } from './motion.tsx'
import { closeSearch, get, goView, openSearch, set, useApp } from './store.ts'
import { IconButton } from './ui.tsx'

const KEEP = 'keni-mail-searches'

function recent(): string[] {
  try {
    const found: unknown = JSON.parse(localStorage.getItem(KEEP) ?? '[]')
    return Array.isArray(found) ? found.filter((one) => typeof one === 'string').slice(0, 4) : []
  } catch {
    return []
  }
}

function remember(query: string) {
  if (query.length < 3) return
  const rest = recent().filter((one) => one.toLowerCase() !== query.toLowerCase())
  localStorage.setItem(KEEP, JSON.stringify([query, ...rest].slice(0, 4)))
}

type Idea = {
  key: string
  label: string
  icon?: IconName
  who?: Address
  text: string
}

const FILTERS: Idea[] = [
  { key: 'unread', label: 'Unread', icon: 'mail-unread', text: 'is:unread ' },
  { key: 'starred', label: 'Starred', icon: 'star', text: 'is:starred ' },
  { key: 'files', label: 'With files', icon: 'paperclip', text: 'has:attachment ' },
  { key: 'from', label: 'From someone', icon: 'at-sign', text: 'from:' },
  { key: 'larger', label: 'With big files', icon: 'file', text: 'larger:5mb ' },
  { key: 'after', label: 'After a date', icon: 'calendar', text: 'after:' },
  { key: 'before', label: 'Before a date', icon: 'calendar', text: 'before:' },
]

const DAYS: [string, string][] = [
  ['today', 'Today'],
  ['7d', 'A week ago'],
  ['1m', 'A month ago'],
  ['1y', 'A year ago'],
]

/** Days to pick after `after:` and `before:`. */
function days(text: string): Idea[] {
  const [, start = '', key = '', typed = ''] = /^(.*?)\b(after|before):(\S*)$/.exec(text) ?? []
  if (!key) return []
  return DAYS.filter(([value]) => value.startsWith(typed.toLowerCase()) && value !== typed).map(
    ([value, label]) => ({
      key: value,
      label,
      icon: 'calendar',
      text: `${start}${key}:${value} `,
    }),
  )
}

/** Opens the search, and closes it again in the same place. */
export function SearchButton() {
  const on = useApp((s) => s.searching)
  return (
    <IconButton
      label={on ? 'Close search  Esc' : 'Search  /'}
      onPointerDown={(event) => on && event.preventDefault()}
      onClick={on ? closeSearch : openSearch}
    >
      <span className="search-icons" data-on={on || undefined}>
        <Icon name="search" size={18} />
        <Icon name="x" size={18} />
      </span>
    </IconButton>
  )
}

/** Takes the place of the mailbox names, so what you look for is the title of the page. */
export function Search({ names }: { names: ReactNode }) {
  const on = useApp((s) => s.searching)
  const view = useApp((s) => s.view)
  const total = useApp((s) => s.page.total)
  const accountId = useApp((s) => s.accountId)
  const [text, setText] = useState(() => (on && view.kind === 'search' ? view.query : ''))
  const back = useRef(on && view.kind === 'search')
  const [looking, setLooking] = useState(false)
  const [people, setPeople] = useState<Address[]>([])
  const field = useRef<HTMLInputElement>(null)
  const query = text.trim()
  const found = view.kind === 'search'

  useEffect(() => {
    if (!on) {
      setPeople([])
      field.current?.blur()
      const timer = setTimeout(() => setText(''), 260)
      return () => clearTimeout(timer)
    }
    if (back.current) return void (back.current = false)
    setText(view.kind === 'search' ? view.query : '')
    field.current?.focus()
  }, [on])

  useEffect(() => {
    if (!on) return
    if (!query) {
      const { view: now, before } = get()
      if (now.kind === 'search') {
        goView(before, true)
      }
      return
    }
    if (/^\w+:$/.test(query)) return
    const { view: seen } = get()
    if (seen.kind === 'search' && seen.query === query) return
    const quick = setTimeout(() => {
      if (get().searching) goView({ kind: 'search', query })
    }, 60)
    const wide = setTimeout(() => {
      setLooking(true)
      engine
        .searchServer(accountId, query)
        .catch(() => 0)
        .finally(() => setLooking(false))
    }, 700)
    return () => {
      clearTimeout(quick)
      clearTimeout(wide)
    }
  }, [query, accountId, on])

  const word = /(?:^|\s)((?:from|to):)?([^\s:]*)$/.exec(text)
  const part = word?.[2] ?? ''
  const asked = word?.[1] ?? ''
  useEffect(() => {
    if (!on || (!part && !asked)) return setPeople([])
    let live = true
    void engine
      .contacts(accountId, part)
      .then((list) => live && setPeople(list.slice(0, asked ? 6 : 2)))
    return () => {
      live = false
    }
  }, [part, asked, accountId, on])

  const known: Idea[] = people
    .filter((one) => !text.includes(one.address))
    .map((one) => ({
      key: one.address,
      label: nameOf(one),
      who: one,
      text: `${text.slice(0, text.length - part.length - asked.length)}${asked || 'from:'}${one.address} `,
    }))
  const dated = days(text)
  const ideas: Idea[] = dated.length
    ? dated
    : asked
      ? known
      : [
          ...known,
          // They can be added to what is there already.
          ...FILTERS.filter((one) => !text.includes(one.text.trim())).map((one) => ({
            ...one,
            text: query ? `${text.trimEnd()} ${one.text}` : one.text,
          })),
          ...(query
            ? []
            : recent().map((one) => ({
                key: `r${one}`,
                label: one,
                icon: 'history' as const,
                text: one,
              }))),
        ]

  const take = (idea: Idea) => {
    setText(idea.text)
    field.current?.focus()
  }
  const toList = () => {
    remember(query)
    field.current?.blur()
    if (get().cursor < 0) set({ cursor: 0 })
  }

  return (
    <>
      <div className="bar-main">
        <div className="bar-names" inert={on}>
          {names}
        </div>
        <div
          className="search"
          data-open={on || undefined}
          inert={!on}
          onClick={() => field.current?.focus()}
        >
          <input
            ref={field}
            value={text}
            placeholder="Search mail"
            aria-label="Search mail"
            spellCheck={false}
            onBlur={() => {
              if (!query && get().searching) closeSearch()
            }}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              const [first] = ideas
              if (event.key === 'Escape') {
                event.stopPropagation()
                event.preventDefault()
                closeSearch()
              } else if (event.key === 'Tab' && !event.shiftKey && first && (first.who || asked)) {
                event.preventDefault()
                take(first)
              } else if ((event.key === 'ArrowDown' || event.key === 'Enter') && query) {
                event.preventDefault()
                toList()
              }
            }}
          />
          {query && found && (
            <small className={looking ? 'sheen' : undefined}>
              {looking && !total ? 'Looking' : count(total)}
            </small>
          )}
        </div>
      </div>
      <Shift
        className="finds"
        data-open={on || undefined}
        inert={!on}
        now={ideas.map((one) => one.key).join()}
        onPointerDown={(event) => event.preventDefault()}
      >
        {ideas.map((one) => (
          <button key={one.key} type="button" className="find" onClick={() => take(one)}>
            {one.who ? (
              <Avatar site={siteFor(one.who)} size={16}>
                <Icon name="user" size={14} />
              </Avatar>
            ) : (
              <Icon name={one.icon ?? 'search'} size={14} />
            )}
            <span>{one.label}</span>
          </button>
        ))}
      </Shift>
    </>
  )
}
