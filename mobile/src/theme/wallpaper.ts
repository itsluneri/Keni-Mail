import type { Accent } from './palette.ts'

/** Only Android can take its color from the wallpaper. */
export const hasWallpaper = false
export const fromWallpaper = (_dark: boolean): Accent | null => null
