import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { usePanGesture } from 'react-native-gesture-handler'
import { makeMutable, withSpring, type SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { between, move } from '../theme/motion.ts'
import { snap } from '../ui/buzz.ts'
import { swiping } from '../ui/swiped.ts'

/** The corners of a page while it isn’t filling the screen. About those of the phone itself. */
export const CORNER = 32
/** How much smaller a page gets when it is pulled. */
const SMALLER = 0.12

/** It stays this far from the edges of the screen. */
const EDGE = 8

export type Pull = { part: SharedValue<number>; x: SharedValue<number>; y: SharedValue<number> }
export const makePull = (): Pull => ({ part: makeMutable(0), x: makeMutable(0), y: makeMutable(0) })

export const mailPull = makePull()
export const settingsPull = makePull()
export const subPull = makePull()

/** The page fills the screen again. */
export function letGo({ part, x, y }: Pull) {
  part.set(withSpring(0, move.normal))
  x.set(withSpring(0, move.normal))
  y.set(withSpring(0, move.normal))
}

/** What a pull does to a page: how small it is, and how far it has moved. */
export function pulled(pull: Pull, width: number, height: number) {
  'worklet'
  const part = pull.part.get()
  const scale = 1 - SMALLER * part
  return {
    scale,
    x: (width * (1 - scale)) / 2 + pull.x.get(),
    y: (height * (1 - scale)) / 2 + pull.y.get(),
  }
}

/**
 * Pulls a page away to the right to go back, from anywhere on it. It gets smaller and comes along
 * with the finger, the way Android shows it, and `onBack` is called when it is let go far enough.
 */
export function usePull(pull: Pull, enabled: boolean, onBack: () => void) {
  const { width, height } = useSafeAreaFrame()
  const { part, x, y } = pull

  return usePanGesture({
    enabled,
    // Only to the right. Up, down and left belong to what is on the page.
    activeOffsetX: 20,
    failOffsetX: -12,
    failOffsetY: [-14, 14],
    onUpdate: ({ translationX, translationY, changeX }) => {
      'worklet'
      const to = between(translationX, 0, width * 0.62)
      // Quick at first, then it resists.
      const eased = 1 - (1 - to) * (1 - to)
      part.set(eased)
      x.set(eased * ((width * SMALLER) / 2 - EDGE))
      const room = (height * SMALLER * eased) / 2 - EDGE * eased
      y.set(Math.max(-room, Math.min(room, translationY * 0.12)))
      const line = width * 0.26
      if (translationX > line && translationX - changeX <= line) scheduleOnRN(snap)
    },
    onDeactivate: ({ translationX, velocityX, canceled }) => {
      'worklet'
      scheduleOnRN(swiping)
      if (!canceled && (translationX > width * 0.26 || velocityX > 700)) scheduleOnRN(onBack)
      else {
        part.set(withSpring(0, move.normal))
        x.set(withSpring(0, move.normal))
        y.set(withSpring(0, move.normal))
      }
    },
  })
}
