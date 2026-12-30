import { Easing, type WithSpringConfig } from 'react-native-reanimated'

const spring = (ratio: number, stiffness: number, clamp = false): WithSpringConfig => ({
  mass: 1,
  stiffness,
  damping: 2 * ratio * Math.sqrt(stiffness),
  overshootClamping: clamp,
})

/** For things that move or change size. Material’s expressive springs, with a little less bounce. */
export const move = {
  fast: spring(0.72, 800),
  normal: spring(0.84, 420),
  slow: spring(0.92, 260),
  /** For whole pages. Fast at first, and it never goes too far. */
  page: spring(1, 320),
  /** For small things that pop. */
  pop: spring(0.52, 620),
}

/** For opacity, which must never overshoot. */
export const fade = {
  fast: spring(1, 3000, true),
  normal: spring(1, 1400, true),
  slow: spring(1, 700, true),
}

/** For pages that grow out of something. Slow at both ends, and never more than a bit at once. */
const EVEN = Easing.bezier(0.3, 0, 0.2, 1)
export const grow = {
  open: { duration: 420, easing: EVEN },
  close: { duration: 390, easing: EVEN },
}

/** Colors change on a clock, because a spring can’t blend them well. */
export const TINT = { duration: 180 }

export function mix(from: number, to: number, part: number) {
  'worklet'
  return from + (to - from) * part
}

/** Where `part` stands between two marks, from 0 to 1. */
export function between(part: number, start: number, end: number) {
  'worklet'
  return Math.min(1, Math.max(0, (part - start) / (end - start)))
}
