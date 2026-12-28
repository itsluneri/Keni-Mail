import type { ReactNode } from 'react'
import { Icon } from './icons.tsx'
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
  const tabs = useApp((s) => !s.spot)
  const leave = tabs
    ? // In the settings window the list on the left is always there.
      back && back !== 'main' && (() => open(back))
    : listed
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
