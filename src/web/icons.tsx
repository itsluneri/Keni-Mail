import type { SVGProps } from 'react'
import { SOLID } from './solid.ts'

export type IconName = keyof typeof SOLID

export function Icon({
  name,
  size = 16,
  bold,
  ...rest
}: { name: IconName; size?: number; bold?: boolean } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      {...(bold ? { stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' } : {})}
      aria-hidden
      {...rest}
      dangerouslySetInnerHTML={{ __html: SOLID[name] }}
    />
  )
}
