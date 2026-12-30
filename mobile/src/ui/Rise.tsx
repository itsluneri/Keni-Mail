import { useEffect, useState, type ReactNode } from 'react'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated'
import { between, move } from '../theme/motion.ts'

/** Rows that come in one after the other, only when a list shows up for the first time. */
export function Rise({ turn, children }: { turn: number; children: ReactNode }) {
  // What it was at first counts, or the row would be built anew later.
  const [first] = useState(turn)
  return first < 0 ? children : <Come turn={first}>{children}</Come>
}

function Come({ turn, children }: { turn: number; children: ReactNode }) {
  const part = useSharedValue(0)
  useEffect(() => {
    part.set(withDelay(turn * 26, withSpring(1, move.normal)))
  }, [part, turn])
  const look = useAnimatedStyle(() => ({
    opacity: between(part.get(), 0, 0.7),
    transform: [{ translateY: 20 * (1 - part.get()) }],
  }))
  return <Animated.View style={look}>{children}</Animated.View>
}
