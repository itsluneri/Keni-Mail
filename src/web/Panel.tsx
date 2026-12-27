import type { ReactNode } from 'react'
import { Icon } from './icons.tsx'
import { get, set, useApp, type Panel } from './store.ts'
import { IconButton } from './ui.tsx'

export const open = (panel: Panel | null) => set({ panel })

export const alone = () => get().spot?.first === get().panel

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
  return (
    <header className="panel-head">
      {back && !first && (
        <IconButton label="Back" onClick={() => open(back)}>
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
