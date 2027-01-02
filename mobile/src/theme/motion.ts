import { Easing, type WithSpringConfig } from 'react-native-reanimated'

/*
 * The ways things move, the same ones as on the computer. There are no others, so everything feels
 * like one piece.
 */

/** Opens, folds, grows or gets another place: a soft start and a long soft stop. */
export const MOVE = { duration: 300, easing: Easing.bezier(0.3, 0, 0.1, 1) }
/** Answers a finger: sets off right away. */
export const TOUCH = { duration: 300, easing: Easing.bezier(0.25, 1, 0.5, 1) }
/** Whatever comes or goes without moving. */
export const FADE = { duration: 150, easing: Easing.bezier(0.25, 0.1, 0.25, 1) }
/** One page makes room for the next. It sets off right away and takes its time to stop. */
export const TURN = { duration: 420, easing: Easing.bezier(0.2, 0.8, 0.2, 1) }

/** Goes on from a finger with the speed that had, and never too far. */
export const THROW: WithSpringConfig = {
  mass: 1,
  stiffness: 300,
  damping: 2 * Math.sqrt(300),
  overshootClamping: true,
}
/** Only for switches: it swings a little past its place and back. */
export const SWING: WithSpringConfig = { mass: 1, stiffness: 420, damping: 24 }

export function mix(from: number, to: number, part: number) {
  'worklet'
  return from + (to - from) * part
}

/** Where `part` stands between two marks, from 0 to 1. */
export function between(part: number, start: number, end: number) {
  'worklet'
  return Math.min(1, Math.max(0, (part - start) / (end - start)))
}
