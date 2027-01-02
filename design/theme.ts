import { useSyncExternalStore } from 'react'
import { settings } from './settings.ts'

export type Theme = 'system' | 'light' | 'dark'

/** Known before the settings are, so the window never opens in the wrong one. */
const KEPT = 'keni theme'
const night = matchMedia('(prefers-color-scheme: dark)')

/** Every color in colors.css has a light and a dark side, and this says which one counts. */
function show(theme: Theme) {
  const root = document.documentElement
  root.style.colorScheme = theme === 'system' ? 'light dark' : theme
  // For the few things that need more than another color.
  root.toggleAttribute('data-dark', theme === 'system' ? night.matches : theme === 'dark')
  localStorage.setItem(KEPT, theme)
}

const kept = localStorage.getItem(KEPT)
export const firstTheme: Theme = kept === 'light' || kept === 'dark' ? kept : 'system'
show(firstTheme)

/** From here on it follows the settings. */
export function followTheme(tell?: (theme: Theme) => void) {
  let now: Theme | undefined
  const look = () => {
    const { theme } = settings.get()
    if (theme === now) return
    now = theme
    show(theme)
    tell?.(theme)
  }
  look()
  night.addEventListener('change', () => show(settings.get().theme))
  return settings.listen(look)
}

const isDark = () => {
  const { theme } = settings.get()
  return theme === 'system' ? night.matches : theme === 'dark'
}

/** For what CSS doesn't reach: mails in their own frame, and drawings. */
export const useDark = () =>
  useSyncExternalStore((run) => {
    night.addEventListener('change', run)
    const stop = settings.listen(run)
    return () => {
      night.removeEventListener('change', run)
      stop()
    }
  }, isDark)
