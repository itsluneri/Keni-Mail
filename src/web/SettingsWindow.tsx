import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as Press } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './icons.tsx'
import { Glide, Slides, Trail, useLeave } from './motion.tsx'
import { open } from './Panel.tsx'
import { depthOf, Page } from './SettingsMenu.tsx'
import { useApp, type Panel } from './store.ts'
import { IconButton } from './ui.tsx'

/** Every page: its icon, its name and the color of the card behind the icon. */
const TABS: [Panel, IconName, string, string][][] = [
  [
    ['main', 'settings', 'General', '#6b6b76'],
    ['accounts', 'at-sign', 'Accounts', '#2f6df6'],
  ],
  [
    ['list', 'list', 'Mail list', '#5b57ee'],
    ['mail', 'send', 'Reading and sending', '#0f8bd0'],
    ['templates', 'clipboard', 'Templates', '#0c938b'],
    ['news', 'bell', 'Notifications', '#e0453f'],
    ['ai', 'ask', 'AI', '#8147ef'],
  ],
  [
    ['boxes', 'sort', 'Mailboxes', '#d9690a'],
    ['labels', 'tag', 'Labels', '#23944f'],
    ['rules', 'filter', 'Rules and blocked', '#cf3d94'],
  ],
  [
    ['keys', 'bolt', 'Shortcuts', '#6b6b76'],
    ['license', 'license', 'License', '#a87a08'],
    ['about', 'rocket', 'About', '#2f6df6'],
  ],
]
const EVERY = TABS.flat()

const INSIDE: [RegExp, Panel][] = [
  [/^(\d|aliases|away|ids)/, 'accounts'],
  [/^(own|icon|folder)/, 'boxes'],
  [/^label/, 'labels'],
  [/^rule/, 'rules'],
  [/^template/, 'templates'],
  [/^ai-/, 'ai'],
]

/** Which tab a page belongs to. */
const tabOf = (panel: Panel) => INSIDE.find(([those]) => those.test(String(panel)))?.[1] ?? panel

/** Everything the search finds: its name on the page, the page, and other words for it. */
const THINGS: [string, Panel, string?][] = [
  ['Appearance', 'main', 'dark light mode theme color'],
  ['Keep running', 'main', 'background close tray quit window'],
  ['Start with the computer', 'main', 'startup boot login autostart'],
  ['Open email links', 'main', 'default mail app mailto'],
  ['Add account', 'accounts', 'new email address gmail outlook icloud'],
  ['Sign-in IDs', 'accounts', 'outlook google microsoft client id'],
  ['Preview', 'list', 'text lines'],
  ['Headings', 'list', 'today yesterday dates'],
  ['Counters', 'list', 'numbers unread badge'],
  ['Tabs show', 'list', 'names icons bar'],
  ['Senders', 'list', 'names addresses'],
  ['Sender logos', 'list', 'pictures avatar'],
  ['Spam filter', 'mail', 'junk scam warning'],
  ['Undo send', 'mail', 'take back delay seconds'],
  ['Remind me', 'mail', 'follow up answer reply days'],
  ['Deliveries', 'mail', 'parcel package orders'],
  ['Load pictures', 'mail', 'images tracking privacy'],
  ['Tell me about', 'news', 'notifications important all nothing'],
  ['On your screen', 'news', 'banner popup windows focus'],
  ['Cards in the app', 'news', 'popup toast'],
  ['Sound', 'news', 'mute noise'],
  ['Send a test', 'news', 'notification try'],
  ['Use AI', 'ai', 'on off turn'],
  ['Who answers', 'ai', 'claude chatgpt openai anthropic key ollama'],
  ['Model', 'ai', 'ollama download claude chatgpt'],
  ['Look at new mail', 'ai', 'priorities labels reminders'],
  ['Show the sidebar', 'ai', 'ask chat'],
  ['Connect other AI apps', 'ai', 'mcp claude chatgpt cursor sign in'],
  ['What it may do', 'ai', 'permissions allow ask'],
  ['Accounts it can see', 'ai', 'permissions privacy hide'],
  ['Show them', 'boxes', 'sidebar left top layout tabs'],
  ['“Needs you” on the left', 'boxes', 'inbox sidebar todo snoozed done waiting'],
  ['New category', 'boxes', 'group sender sort'],
  ['Folders', 'boxes', 'new folder color'],
  ['New label', 'labels', 'tag color'],
  ['New rule', 'rules', 'filter automatic move'],
  ['Blocked senders', 'rules', 'block unblock'],
  ['Updates', 'about', 'version new check'],
]
const OF_ONE: [string, string][] = [
  ['Your name', 'sender from'],
  ['Signature', 'footer'],
  ['Password', 'api key sign in'],
  ['Other addresses', 'alias send as from'],
  ['Out of office', 'vacation holiday away automatic answer'],
  ['Remove account', 'delete sign out log out'],
]

type Hit = { label: string; page: Panel; note: string }

function useSearch(text: string): Hit[] {
  const accounts = useApp((s) => s.accounts)
  const now = useApp((s) => s.accountId)
  const query = text.toLowerCase().split(/\s+/).filter(Boolean)
  if (!query.length) return []
  const one = accounts.find((it) => it.id === now) ?? accounts[0]
  const name = (page: Panel) => EVERY.find(([key]) => key === page)?.[2] ?? ''
  const all: (Hit & { words: string })[] = [
    ...EVERY.map(([page, , label]) => ({ label, page, note: '', words: '' })),
    ...accounts.map((it) => ({ label: it.email, page: it.id, note: 'Accounts', words: it.name })),
    ...THINGS.map(([label, page, words = '']) => ({ label, page, note: name(page), words })),
    ...(one
      ? OF_ONE.map(([label, words]) => ({ label, page: one.id, note: one.email, words }))
      : []),
  ]
  const rank = (hit: Hit & { words: string }) => {
    const label = hit.label.toLowerCase()
    const every = `${label} ${hit.words} ${hit.note}`.toLowerCase()
    if (!query.every((word) => every.includes(word))) return 0
    if (label.startsWith(query.join(' '))) return 3
    return query.every((word) => label.includes(word)) ? 2 : 1
  }
  return all
    .map((hit) => ({ hit, rank: rank(hit) }))
    .filter((it) => it.rank)
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 12)
    .map((it) => it.hit)
}

const FOCUS = 'button, input, textarea, select, [tabindex="0"], [contenteditable="true"]'
const covered = () =>
  document.querySelector('.popover:not([data-leaving]), .suggest:not([data-leaving]), .signin')

export function SettingsWindow({ panel }: { panel: Panel }) {
  const box = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const [finding, setFinding] = useState(false)
  const [found, setFound] = useState<Hit | null>(null)
  const hits = useSearch(text)
  const settings = useApp((s) => s.settings)
  const update = useApp((s) => s.update.state === 'ready' || s.update.state === 'manual')
  const trouble = useApp((s) =>
    s.accounts.some((one) => one.state === 'auth' || one.state === 'offline'),
  )
  const tab = tabOf(panel)
  useLeave(box)

  useEffect(() => {
    const before = document.activeElement
    return () => {
      const now = document.activeElement
      if (now && now !== document.body && !now.closest('.settings')) return
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const it = box.current
      if (!it || covered()) return
      if (event.key === 'Escape') {
        event.stopPropagation()
        event.preventDefault()
        if (text) setText('')
        else open(null)
      }
      const typing = event.key.length === 1 && event.key !== ' '
      if (typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const now = document.activeElement
        if (!now?.matches('input, textarea, select, [contenteditable="true"]'))
          it.querySelector<HTMLElement>('.settings-find input')?.focus()
      }
      if (event.key !== 'Tab') return
      // Tab stays in here as long as the window is open.
      const list = [...it.querySelectorAll<HTMLElement>(FOCUS)].filter(
        (one) => !one.closest('[inert], [aria-hidden]') && one.offsetWidth && one.tabIndex >= 0,
      )
      const end = event.shiftKey ? list[0] : list.at(-1)
      if (it.contains(document.activeElement) && document.activeElement !== end) return
      event.preventDefault()
      ;(event.shiftKey ? list.at(-1) : list[0])?.focus()
    }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [text])

  // Shows where the thing you searched for is.
  useEffect(() => {
    if (!found?.note) return
    const those = [
      ...(page.current?.querySelectorAll<HTMLElement>(
        '.slide:not([aria-hidden]) :is(.setting, .field, .menu-title, .help, .panel-head .end, .panel-foot button)',
      ) ?? []),
    ]
    // Some rows are only there once something else is set up. Then that part lights up.
    const instead = page.current?.querySelector<HTMLElement>(
      `.slide:not([aria-hidden]) [data-stands-for="${found.label}"]`,
    )
    const it =
      those.find(
        (one) => one.textContent.trim().startsWith(found.label) && !one.closest('[inert]'),
      ) ?? (instead && !instead.closest('[inert]') ? instead : those[0])
    if (!it) return
    it.scrollIntoView({ block: 'nearest' })
    it.dataset['found'] = ''
    const done = setTimeout(() => delete it.dataset['found'], 1600)
    return () => {
      clearTimeout(done)
      delete it.dataset['found']
    }
  }, [found])

  const go = (hit: Hit | undefined) => {
    if (!hit) return
    setText('')
    open(hit.page)
    setFound({ ...hit })
  }
  const keys = (event: Press<HTMLInputElement>) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) go(hits[at])
    if (!by) return
    event.preventDefault()
    if (text) return setAt((at + by + hits.length) % (hits.length || 1))
    const next = EVERY[EVERY.findIndex(([key]) => key === tab) + by]
    if (next) open(next[0])
  }
  const note = (key: Panel) =>
    key === 'accounts' && trouble ? (
      <Icon name="alert-circle" size={16} className="bad" />
    ) : key === 'about' && update ? (
      <small className="new">Update</small>
    ) : key === 'news' && settings?.notify === 'none' ? (
      <small>Off</small>
    ) : null

  return createPortal(
    <div
      ref={box}
      className="settings"
      onPointerDown={(event) => event.target === event.currentTarget && open(null)}
    >
      <section className="settings-window" role="dialog" aria-modal aria-label="Settings">
        <div className="settings-side">
          {/* Reads as the title until you click it or start typing. */}
          <label
            className="settings-find"
            data-on={finding || !!text || undefined}
            onMouseDown={(event) => {
              // A click on the icon must not take the cursor away.
              if (!(event.target instanceof HTMLInputElement)) event.preventDefault()
              setFinding(true)
            }}
          >
            <input
              autoFocus
              spellCheck={false}
              aria-label="Search settings"
              placeholder={finding ? 'Search' : 'Settings'}
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                setAt(0)
              }}
              onKeyDown={keys}
              onBlur={() => setFinding(false)}
            />
            <Icon name="search" size={16} />
          </label>
          {text.trim() ? (
            <div key="hits" className="settings-tabs" role="listbox" aria-label="Results">
              <Trail />
              {hits.map((hit, index) => (
                <button
                  key={`${hit.page} ${hit.label}`}
                  type="button"
                  role="option"
                  aria-selected={index === at}
                  className="settings-tab settings-hit"
                  data-current={index === at || undefined}
                  onPointerMove={() => setAt(index)}
                  onClick={() => go(hit)}
                >
                  <span>
                    {hit.label}
                    {hit.note && <em>{hit.note}</em>}
                  </span>
                </button>
              ))}
              {!hits.length && <p>Nothing found</p>}
            </div>
          ) : (
            <nav key="tabs" className="settings-tabs">
              <Trail />
              <Glide />
              {TABS.map((group) =>
                group.map(([key, icon, label, color], index) => (
                  <button
                    key={key}
                    type="button"
                    className="settings-tab"
                    data-first={!index || undefined}
                    aria-current={key === tab || undefined}
                    onClick={() => open(key)}
                  >
                    <i className="icon-card" style={{ '--card': color } as CSSProperties}>
                      <Icon name={icon} size={14} />
                    </i>
                    <span>{label}</span>
                    {note(key)}
                  </button>
                )),
              )}
            </nav>
          )}
        </div>
        <div className="settings-body">
          <div ref={page} className="panel settings-page">
            <Slides page={String(panel)} depth={depthOf(panel)} fixed>
              <Page panel={panel} />
            </Slides>
          </div>
          <IconButton
            icon="x"
            label="Close  Esc"
            className="icon-button settings-close"
            onClick={() => open(null)}
          />
        </div>
      </section>
    </div>,
    document.body,
  )
}
