import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { Address } from '../shared/types.ts'
import { FREE, hostOf, siteOf } from '../shared/domain.ts'
import { engine } from './engine.ts'
import { refine, type Logo } from './logo.ts'
import { get, useApp } from './store.ts'

const known = new Map<string, Logo | null>()
const asking = new Map<string, Promise<Logo | null>>()

function ask(site: string) {
  const had = asking.get(site)
  if (had) return had
  const job = engine
    .logo(site)
    .then((data) => (data ? refine(data).catch(() => null) : null))
    .then(
      (logo) => {
        known.set(site, logo)
        asking.delete(site)
        return logo
      },
      () => {
        asking.delete(site)
        return null
      },
    )
  asking.set(site, job)
  return job
}

export const isKnown = (site: string) => known.has(site)

export function warm(sites: string[]) {
  if (get().settings?.logos === false) return
  for (const site of sites) if (site && !known.has(site)) void ask(site)
}

export function useLogo(site: string) {
  const on = useApp((s) => s.settings?.logos !== false)
  const [found, setFound] = useState<{ site: string; logo: Logo | null } | null>(null)
  const now = known.get(site)
  useEffect(() => {
    if (!on || !site || known.has(site)) return
    let live = true
    void ask(site).then((logo) => live && setFound({ site, logo }))
    return () => {
      live = false
    }
  }, [site, on])
  if (!on || !site) return null
  return now ?? (found?.site === site ? found.logo : null)
}

/** The logo of a sender who has one. Everyone else only has a name. */
export function Avatar({
  site,
  size = 20,
  children = null,
}: {
  site: string
  size?: number
  children?: ReactNode
}) {
  const logo = useLogo(site)
  const [late] = useState(() => !known.has(site))
  if (!logo) return children
  return (
    <span
      className="avatar"
      data-tone={logo.tone}
      data-late={late || undefined}
      style={{ '--size': `${size}px` } as CSSProperties}
      aria-hidden
    >
      <img src={logo.src} alt="" draggable={false} />
    </span>
  )
}

export const siteFor = (who: Address) => {
  const host = hostOf(who.address)
  return FREE.has(host) || !host.includes('.') ? '' : siteOf(host)
}
