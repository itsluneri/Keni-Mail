import { useEffect } from 'react'
import { useSharedValue, withSpring } from 'react-native-reanimated'
import { move } from '../theme/motion.ts'

/** A number that springs to wherever it is told to be. */
export function useSpring(to: number, how = move.normal, from = to) {
  const value = useSharedValue(from)
  useEffect(() => {
    value.set(withSpring(to, how))
  }, [to, how, value])
  return value
}
