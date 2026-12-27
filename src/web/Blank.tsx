import type { ReactNode } from 'react'
import { Dots } from './Dots.tsx'
import type { IconName } from './icons.tsx'

export function Blank({
  icon,
  title,
  children,
}: {
  icon: IconName
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <Dots icon={icon} />
      <strong>{title}</strong>
      {children}
    </div>
  )
}
