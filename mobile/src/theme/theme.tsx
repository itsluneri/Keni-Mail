import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useColorScheme } from 'react-native'
import { useApp } from '../data/store.ts'
import { accentOf, neutral, type Accent, type Neutral } from './palette.ts'
import { SEED } from './seed.ts'
import { fromWallpaper } from './wallpaper'

export type Theme = Neutral & Accent & { dark: boolean }

const Context = createContext<Theme | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const theme = useApp((s) => s.settings.theme)
  const wallpaper = useApp((s) => s.settings.wallpaper)
  const dark = theme === 'system' ? system === 'dark' : theme === 'dark'
  const value = useMemo(() => {
    const accent = (wallpaper && fromWallpaper(dark)) || accentOf(SEED, dark)
    return { ...neutral(dark), ...accent, dark }
  }, [dark, wallpaper])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useTheme() {
  const theme = useContext(Context)
  if (!theme) throw new Error('No theme')
  return theme
}
