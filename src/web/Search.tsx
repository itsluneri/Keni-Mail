import { useEffect, useRef, useState } from 'react'
import type { Address } from '../shared/types.ts'
import { Avatar, siteFor } from './Avatar.tsx'
import { engine } from './engine.ts'
import { count, nameOf } from './format.ts'
import { Icon, type IconName } from './icons.tsx'
import { closeSearch, get, goView, openSearch, set, useApp } from './store.ts'
import { IconButton, Suggest } from './ui.tsx'

const KEEP = 'keni-mail-searches'

export const reach = () => Math.min(300, Math.round(innerWidth * 0.4))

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
  go?: boolean
}

const FILTERS: Idea[] = [
  { key: 'unread', label: 'Unread', icon: 'mail-unread', text: 'is:unread ', go: true },
  { key: 'starred', label: 'Starred', icon: 'star', text: 'is:starred ', go: true },
  { key: 'files', label: 'With files', icon: 'paperclip', text: 'has:attachment ', go: true },
  { key: 'from', label: 'From someone', icon: 'at-sign', text: 'from:' },
  { key: 'after', label: 'Since a day', icon: 'calendar', text: 'after:' },
  { key: 'before', label: 'Before a day', icon: 'calendar', text: 'before:' },
  { key: 'larger', label: 'With big files', icon: 'file', text: 'larger:5mb ', go: true },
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
      go: true,
    }),
  )
}

export function Search() {
  const on = useApp((s) => s.searching)
  const view = useApp((s) => s.view)
  const total = useApp((s) => s.page.total)
  const accountId = useApp((s) => s.accountId)
  const [text, setText] = useState(() => (on && view.kind === 'search' ? view.query : ''))
  const back = useRef(on && view.kind === 'search')
  const [looking, setLooking] = useState(false)
  const [focused, setFocused] = useState(false)
  const [people, setPeople] = useState<Address[]>([])
  const [at, setAt] = useState(-1)
  const box = useRef<HTMLDivElement>(null)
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
    setAt(-1)
    if (!on || (!part && !asked)) return setPeople([])
    let live = true
    void engine
      .contacts(accountId, part)
      .then((list) => live && setPeople(asked ? list : list.slice(0, 3)))
    return () => {
      live = false
    }
  }, [part, asked, accountId, on])

  const dated = days(text)
  const ideas: Idea[] = dated.length
    ? dated
    : query
      ? asked || !text.endsWith(' ')
        ? people
            .filter((one) => !text.includes(one.address))
            .map((one) => ({
              key: one.address,
              label: nameOf(one),
              who: one,
              text: `${text.slice(0, text.length - part.length - asked.length)}${asked || 'from:'}${one.address} `,
              go: true,
            }))
        : []
      : [
          ...FILTERS,
          ...recent().map((one) => ({
            key: `r${one}`,
            label: one,
            icon: 'history' as const,
            text: one,
            go: true,
          })),
        ]
  const shown = on && focused && ideas.length > 0

  const take = (idea: Idea) => {
    setText(idea.text)
    setAt(-1)
    field.current?.focus()
  }
  const toList = () => {
    remember(query)
    field.current?.blur()
    if (get().cursor < 0) set({ cursor: 0 })
  }

  return (
    <div className="search" ref={box} data-open={on || undefined}>
      <IconButton
        icon="search"
        label="Search  /"
        tabIndex={on ? -1 : 0}
        onClick={() => (on ? field.current?.focus() : openSearch())}
      />
      <input
        ref={field}
        value={text}
        placeholder="Search mail"
        aria-label="Search mail"
        spellCheck={false}
        tabIndex={on ? 0 : -1}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false)
          if (!query && get().searching) closeSearch()
        }}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            event.preventDefault()
            return closeSearch()
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            const by = event.key === 'ArrowDown' ? 1 : -1
            if (shown && (!query || at >= 0 || by < 0))
              return setAt(Math.max(-1, Math.min(ideas.length - 1, at + by)))
            if (by > 0) toList()
          }
          if (event.key === 'Tab' && shown && query) {
            event.preventDefault()
            const idea = ideas[Math.max(0, at)]
            if (idea) take(idea)
          }
          if (event.key === 'Enter') {
            event.preventDefault()
            const idea = ideas[at]
            if (idea) take(idea)
            else if (query) toList()
          }
        }}
      />
      <span className="search-end">
        {query && found && (
          <small className={looking ? 'sheen' : undefined}>
            {looking && !total ? 'Looking' : count(total)}
          </small>
        )}
        <IconButton
          icon="x-circle"
          label="Close search  Esc"
          tabIndex={on ? 0 : -1}
          onPointerDown={(event) => event.preventDefault()}
          onClick={closeSearch}
        />
      </span>
      {shown && (
        <Suggest anchor={box} width={reach}>
          {ideas.map((one, index) => (
            <button
              key={one.key}
              type="button"
              tabIndex={-1}
              className="menu-item"
              data-current={index === at || undefined}
              onPointerDown={(event) => {
                event.preventDefault()
                take(one)
              }}
            >
              {one.who ? (
                <Avatar site={siteFor(one.who)} size={18}>
                  <Icon name="user" size={16} />
                </Avatar>
              ) : (
                <Icon name={one.icon ?? 'search'} size={16} />
              )}
              <span>{one.label}</span>
              {one.who?.name && <small>{one.who.address}</small>}
            </button>
          ))}
        </Suggest>
      )}
    </div>
  )
}
