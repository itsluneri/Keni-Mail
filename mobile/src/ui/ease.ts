import { cubicBezier } from 'react-native-reanimated'

/**
 * For things that only change when something is tapped. They run outside of our code and cost
 * nothing while they stand still, which matters in a long list.
 */
const SOFT = cubicBezier(0.2, 0, 0, 1)
/** Goes a little too far and comes back. */
const POP = cubicBezier(0.34, 1.7, 0.5, 1)

const ease = <T extends string>(names: readonly T[], duration: number) => ({
  transitionProperty: [...names],
  transitionDuration: duration,
  transitionTimingFunction: SOFT,
})

export const soft = <T extends string>(...names: T[]) => ease(names, 220)
export const quick = <T extends string>(...names: T[]) => ease(names, 110)
/** The size pops, everything else that changes with it stays calm. */
export const pop = <T extends string>(...names: T[]) => ({
  transitionProperty: [...names, 'transform' as const],
  transitionDuration: [...names.map(() => 200), 340],
  transitionTimingFunction: [...names.map(() => SOFT), POP],
})
