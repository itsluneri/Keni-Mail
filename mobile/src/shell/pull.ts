import { usePanGesture } from 'react-native-gesture-handler'
import { makeMutable, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { between, FADE, THROW } from '../theme/motion.ts'
import { snap } from '../ui/buzz.ts'
import { swiping } from '../ui/swiped.ts'

/** How much smaller a page gets when it is pulled, and how far it stays from the edges then. */
const SMALLER = 0.13
const EDGE = 8
/** From here on letting go means going back. */
const FAR = 0.24

/** The arrow at the edge: how far it has come out, how high, on which side, and whether it counts. */
export const arrow = {
  part: makeMutable(0),
  y: makeMutable(0),
  side: makeMutable(1),
  sure: makeMutable(0),
}

/**
 * Going back the way Android shows it: a finger that goes sideways from either edge, or from anywhere
 * on the page, makes the window smaller, it comes along with the finger, and what is behind it shows.
 * An arrow comes out of the edge, and turns blue once letting go counts.
 */
export function usePull(enabled: boolean, onBack: () => void) {
  const { width, height } = useSafeAreaFrame()
  const part = useSharedValue(0)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const sure = useSharedValue(0)
  const start = useSharedValue(0)

  const gesture = usePanGesture({
    enabled,
    activeOffsetX: [-22, 22],
    failOffsetY: [-16, 16],
    onBegin: ({ absoluteX }) => {
      'worklet'
      start.set(absoluteX)
    },
    onActivate: ({ absoluteX, absoluteY }) => {
      'worklet'
      // How far it went is counted from here on, so only its start says which way it goes.
      arrow.y.set(absoluteY)
      arrow.side.set(absoluteX > start.get() ? 1 : -1)
      arrow.sure.set(0)
      sure.set(0)
    },
    onUpdate: ({ translationX, translationY }) => {
      'worklet'
      const side = arrow.side.get()
      const way = Math.max(0, translationX * side)
      const to = between(way, 0, width * 0.6)
      // Quick at first, then it resists.
      const eased = 1 - (1 - to) * (1 - to)
      part.set(eased)
      x.set(side * eased * ((width * SMALLER) / 2 - EDGE))
      const room = (height * SMALLER * eased) / 2 - EDGE * eased
      y.set(Math.max(-room, Math.min(room, translationY * 0.14)))
      arrow.part.set(between(way, 0, width * 0.14))
      const now = way > width * FAR ? 1 : 0
      if (now !== sure.get()) {
        sure.set(now)
        arrow.sure.set(withTiming(now, FADE))
        if (now) scheduleOnRN(snap)
      }
    },
    onDeactivate: ({ translationX, velocityX, canceled }) => {
      'worklet'
      const side = arrow.side.get()
      const way = translationX * side
      scheduleOnRN(swiping)
      arrow.part.set(withTiming(0, FADE))
      if (!canceled && way > 0 && (way > width * FAR || velocityX * side > 700))
        scheduleOnRN(onBack)
      else {
        part.set(withSpring(0, THROW))
        x.set(withSpring(0, THROW))
        y.set(withSpring(0, THROW))
      }
    },
  })
  /** The page fills the screen again. */
  const letGo = () => {
    part.set(withSpring(0, THROW))
    x.set(withSpring(0, THROW))
    y.set(withSpring(0, THROW))
  }
  return { gesture, part, x, y, letGo }
}

/** How a page looks that is pulled by this much, from its middle. */
export function smaller(part: number) {
  'worklet'
  return 1 - SMALLER * part
}
