import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useColorScheme } from 'react-native'
import { useApp } from '../data/store.ts'
import { palette, type Palette } from './palette.ts'

export type Theme = Palette & { dark: boolean }

const Context = createContext<Theme | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme()
  const theme = useApp((s) => s.settings.theme)
  const dark = theme === 'system' ? system === 'dark' : theme === 'dark'
  const value = useMemo(() => ({ ...palette(dark), dark }), [dark])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useTheme() {
  const theme = useContext(Context)
  if (!theme) throw new Error('No theme')
  return theme
}
