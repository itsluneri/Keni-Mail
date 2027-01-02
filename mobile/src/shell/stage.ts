import { makeMutable, useAnimatedScrollHandler, type SharedValue } from 'react-native-reanimated'
import type { ViewRef } from '../ui/refs.ts'

/** 1 while the main button has turned into a page, so there are never two of them. */
export const taken = makeMutable(0)
/** 1 while the page to write on is on its way out. Nothing in it has to make room for the keyboard anymore. */
export const leaving = makeMutable(0)
/** 1 while the button to write is only its icon, because somebody reads on in a list. */
export const folded = makeMutable(0)
export const folding = makeMutable(0)
/** How far a note has come up. The button to write makes room for it. */
export const noted = makeMutable(0)

/** Tells the row on top how far something has been scrolled. */
export const useScroll = (y: SharedValue<number>) =>
  useAnimatedScrollHandler({
    onScroll: ({ contentOffset }) => {
      y.set(contentOffset.y)
    },
  })

export type Rect = { x: number; y: number; w: number; h: number }

/* Where the main buttons stand, so a page can grow out of them and find its way back. */

/** Mails can lie on top of each other, and each has the same buttons. The last one is the one on top. */
const spots = new Map<string, ViewRef[]>()
/** Buttons that move by themselves say where they stand, because measuring them would come too late. */
export const places = new Map<string, () => Rect>()
export const spot = (key: string) => (view: ViewRef | null) => {
  if (!view) return
  spots.set(key, [...(spots.get(key) ?? []), view])
  return () => void spots.set(key, spots.get(key)?.filter((one) => one !== view) ?? [])
}

/** The place of a button on the screen, or null when it isn’t there. */
export const find = (key: string) =>
  new Promise<Rect | null>((done) => {
    const known = places.get(key)
    if (known) return done(known())
    const view = spots.get(key)?.at(-1)
    if (!view) return done(null)
    view.measureInWindow((x, y, w, h) => done(w && h ? { x, y, w, h } : null))
  })
