import { Platform } from 'react-native'
import type { Accent } from './palette.ts'

type Compose = typeof import('@expo/ui/jetpack-compose')

/** Android makes a color from the wallpaper since version 12. */
export const hasWallpaper = Number(Platform.Version) >= 31

/**
 * The color Android made from the wallpaper. It comes with an opacity at the end, which is cut off.
 * What reads it is only loaded when someone wants it, so it can never keep the app from starting.
 */
export function fromWallpaper(dark: boolean): Accent | null {
  if (!hasWallpaper) return null
  try {
    const compose = require('@expo/ui/jetpack-compose') as Compose
    const { primary, onPrimary } = compose.getMaterialColors({ scheme: dark ? 'dark' : 'light' })
    return { accent: primary.slice(0, 7), onAccent: onPrimary.slice(0, 7) }
  } catch {
    return null
  }
}
