import { cubicBezier } from 'react-native-reanimated'

/**
 * For things that only change when something is tapped. They run outside of our code and cost
 * nothing while they stand still, which matters in a long list. The same speeds as in motion.ts.
 */
const MOVE = cubicBezier(0.3, 0, 0.1, 1)
const FADE = cubicBezier(0.25, 0.1, 0.25, 1)

/** Gets another place, size or shape. */
export const soft = <T extends string>(...names: T[]) => ({
  transitionProperty: names,
  transitionDuration: 300,
  transitionTimingFunction: MOVE,
})
/** Comes, goes or gets another color. */
export const quick = <T extends string>(...names: T[]) => ({
  transitionProperty: names,
  transitionDuration: 150,
  transitionTimingFunction: FADE,
})
