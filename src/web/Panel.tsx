import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './icons.tsx'
import { Unfold } from './motion.tsx'
import { get, set, useApp, type Panel } from './store.ts'
import { IconButton } from './ui.tsx'

export const open = (panel: Panel | null) => set({ panel })

export const alone = () => {
  const { spot, panel } = get()
  return spot?.first === panel || (spot?.first === 'more' && spot.entry === panel)
}

export const done = (back: Panel) => open(alone() ? null : back)

export function Head({
  title,
  back,
  children,
}: {
  title: string
  back?: Panel
  children?: ReactNode
}) {
  const first = useApp((s) => s.spot?.first === s.panel)
  const before = useApp((s) => s.spot?.back)
  const listed = useApp((s) => s.spot?.first === 'more' && s.spot.entry === s.panel)
  const leave = listed
    ? () => open('more')
    : first
      ? before &&
        (() => {
          open(null)
          before()
        })
      : back && (() => open(back))
  return (
    <header className="panel-head">
      {leave && (
        <IconButton label="Back" onClick={leave}>
          <Icon name="arrow-left" size={16} />
        </IconButton>
      )}
      <strong>{title}</strong>
      {children}
    </header>
  )
}

export function Line({
  label,
  note,
  children,
}: {
  label: string
  note?: string
  children: ReactNode
}) {
  return (
    <div className="setting">
      <span>
        {label}
        {note && <em>{note}</em>}
      </span>
      {children}
    </div>
  )
}

/** A row that leads to another page. */
export function Way({
  to,
  label,
  note = '',
  bad = false,
}: {
  to: Panel
  label: string
  note?: string
  bad?: boolean
}) {
  return (
    <button type="button" className="setting link-row" onClick={() => open(to)}>
      <span>{label}</span>
      <small data-bad={bad || undefined}>{note}</small>
      <Icon name="chevron-right" size={14} />
    </button>
  )
}

/** What few people ever change. It stays folded, so a page is short. */
export function More({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!shown) return
    const timer = setTimeout(
      () => end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      200,
    )
    return () => clearTimeout(timer)
  }, [shown])
  return (
    <div className="panel-part more-part">
      <button
        type="button"
        className="setting link-row"
        aria-expanded={shown}
        onClick={() => setShown(!shown)}
      >
        <span>More</span>
        <Icon name="chevron-down" size={14} />
      </button>
      <Unfold open={shown}>{children}</Unfold>
      <div ref={end} />
    </div>
  )
}
