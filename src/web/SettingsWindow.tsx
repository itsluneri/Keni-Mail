import { useEffect, useRef, type CSSProperties, type KeyboardEvent as Press } from 'react'
import { createPortal } from 'react-dom'
import { isTroubled } from './AddressPane.tsx'
import { Icon, type IconName } from './icons.tsx'
import { Glide, Slides, useLeave } from './motion.tsx'
import { open } from './Panel.tsx'
import { depthOf, Page } from './SettingsMenu.tsx'
import { useApp, type Panel } from './store.ts'
import { IconButton } from './ui.tsx'

/** Every page: its icon, its name and the color of the card behind the icon. */
const TABS: [Panel, IconName, string, string][] = [
  ['main', 'settings', 'General', '#6b6b76'],
  ['accounts', 'at-sign', 'Accounts', '#2f6df6'],
  ['mail', 'mail', 'Mail', '#0f8bd0'],
  ['news', 'bell', 'Notifications', '#e0453f'],
  ['ai', 'ask', 'AI', '#8147ef'],
  ['about', 'rocket', 'About', '#d9690a'],
]

const INSIDE: [RegExp, Panel][] = [
  [/^keys$/, 'main'],
  [/^(\d|aliases|address|away|ids)/, 'accounts'],
  [/^(boxes|own|icon|folder|label|rule|template)/, 'mail'],
  [/^ai-/, 'ai'],
  [/^license$/, 'about'],
]

/** Which tab a page belongs to. */
const tabOf = (panel: Panel) => INSIDE.find(([those]) => those.test(String(panel)))?.[1] ?? panel

const FOCUS = 'button, input, textarea, select, [tabindex="0"], [contenteditable="true"]'
const covered = () =>
  document.querySelector('.popover:not([data-leaving]), .suggest:not([data-leaving]), .signin')

export function SettingsWindow({ panel }: { panel: Panel }) {
  const box = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLElement>(null)
  const update = useApp((s) => s.update.state === 'ready' || s.update.state === 'manual')
  const trouble = useApp((s) =>
    s.accounts.some(
      (one) => one.state === 'auth' || one.state === 'offline' || one.aliases.some(isTroubled),
    ),
  )
  const tab = tabOf(panel)
  const place = TABS.findIndex(([key]) => key === tab)
  useLeave(box)

  useEffect(() => {
    const before = document.activeElement
    if (!frame.current?.contains(before)) frame.current?.focus({ preventScroll: true })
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
        open(null)
      }
      if (event.key !== 'Tab') return
      // Tab stays in here as long as the window is open.
      const list = [...it.querySelectorAll<HTMLElement>(FOCUS)].filter(
        (one) => !one.closest('[inert], [aria-hidden]') && one.offsetWidth && one.tabIndex >= 0,
      )
      const end = event.shiftKey ? list[0] : list.at(-1)
      const now = document.activeElement
      if (it.contains(now) && now !== end && !(event.shiftKey && now === frame.current)) return
      event.preventDefault()
      ;(event.shiftKey ? list.at(-1) : list[0])?.focus()
    }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  }, [])

  const keys = (event: Press<HTMLElement>) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    const next = by && TABS[place + by]
    if (!next) return
    event.preventDefault()
    open(next[0])
    ;(event.currentTarget.children[place + by + 1] as HTMLElement | undefined)?.focus()
  }

  return createPortal(
    <div
      ref={box}
      className="settings"
      onPointerDown={(event) => event.target === event.currentTarget && open(null)}
    >
      <section
        ref={frame}
        className="settings-window"
        role="dialog"
        aria-modal
        aria-label="Settings"
        tabIndex={-1}
      >
        <header className="settings-bar">
          <nav onKeyDown={keys}>
            <Glide />
            {TABS.map(([key, icon, label, color]) => (
              <button
                key={key}
                type="button"
                className="settings-tab"
                aria-current={key === tab || undefined}
                data-dot={
                  key === 'accounts' && trouble
                    ? 'bad'
                    : key === 'about' && update
                      ? 'new'
                      : undefined
                }
                onClick={() => open(key)}
              >
                <i className="icon-card" style={{ '--card': color } as CSSProperties}>
                  <Icon name={icon} size={16} />
                </i>
                {label}
              </button>
            ))}
          </nav>
          <IconButton icon="x" label="Close  Esc" onClick={() => open(null)} />
        </header>
        <div className="panel settings-page">
          <Slides page={String(panel)} depth={depthOf(panel) + place / 100}>
            <Page panel={panel} />
          </Slides>
        </div>
      </section>
    </div>,
    document.body,
  )
}
