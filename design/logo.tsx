import type { CSSProperties } from 'react'
import logos from './logos.json'

/** Fetched from the brands' own sites and trimmed the way the app does it. */
const LOGOS: Partial<Record<string, { src: string; tone: string }>> = logos

export const hasLogo = (site: string | undefined): site is string => !!site && site in LOGOS

/** The logo of a brand, drawn like in the app. */
export function Logo({ site, size = 20 }: { site: string; size?: number }) {
  const logo = LOGOS[site]
  if (!logo) return null
  return (
    <span
      className="logo"
      data-tone={logo.tone}
      style={{ '--size': `${size}px` } as CSSProperties}
      aria-hidden
    >
      <img src={logo.src} alt="" draggable={false} />
    </span>
  )
}
