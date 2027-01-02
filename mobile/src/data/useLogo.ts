import { useEffect, useState } from 'react'
import { logoOf } from './logos.ts'
import { source, useApp } from './store.ts'

type Logo = { src: string; tone: string }
const found = new Map<string, Logo | null>()
const asking = new Map<string, Promise<void>>()

/** The logo of a site: one that came with the app, or the one the site itself has. */
export function useLogo(site: string): Logo | undefined {
  const on = useApp((s) => s.settings.logos)
  const known = logoOf(site) ?? found.get(site) ?? undefined
  const [, again] = useState(0)
  useEffect(() => {
    if (!on || !site || logoOf(site) || found.has(site)) return
    let stale = false
    const job =
      asking.get(site) ??
      source.logo(site).then((src) => {
        found.set(site, src ? { src, tone: 'whole' } : null)
        asking.delete(site)
      })
    asking.set(site, job)
    void job.then(() => !stale && again((n) => n + 1))
    return () => {
      stale = true
    }
  }, [site, on])
  return on ? known : undefined
}
