import { makeMutable, useAnimatedScrollHandler, type SharedValue } from 'react-native-reanimated'
import type { ViewRef } from '../ui/refs.ts'

/** How far the menu on the left is open. */
export const menu = makeMutable(0)
/** How much of the width it takes. */
export const MENU = 0.82

/** How far a page has come in over the lists: a mail, the settings, and one on top of those. */
export const depth = makeMutable(0)
export const aside = makeMutable(0)
export const over = makeMutable(0)
/** How far what lies below moves aside for it. */
export const PASS = 0.22

/** 1 while the main button has turned into a page, so there are never two of them. */
export const taken = makeMutable(0)

/** Tells the row on top how far a list has moved. */
export const useScroll = (y: SharedValue<number>) =>
  useAnimatedScrollHandler({
    onScroll: ({ contentOffset }) => {
      y.set(contentOffset.y)
    },
  })

export type Rect = { x: number; y: number; w: number; h: number }

/* Where the main buttons stand, so a page can grow out of them and find its way back. */

const spots = new Map<string, ViewRef>()
export const spot = (key: string) => (view: ViewRef | null) => {
  if (!view) return
  spots.set(key, view)
  return () => {
    if (spots.get(key) === view) spots.delete(key)
  }
}

/** The place of a button on the screen, or null when it isn’t there. */
export const find = (key: string) =>
  new Promise<Rect | null>((done) => {
    const view = spots.get(key)
    if (!view) return done(null)
    view.measureInWindow((x, y, w, h) => done(w && h ? { x, y, w, h } : null))
  })
