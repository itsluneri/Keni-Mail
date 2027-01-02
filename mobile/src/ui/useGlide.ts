import { useEffect } from 'react'
import { useSharedValue, withTiming, type WithTimingConfig } from 'react-native-reanimated'
import { MOVE } from '../theme/motion.ts'

/** A number that glides to wherever it is told to be. */
export function useGlide(to: number, how: WithTimingConfig = MOVE, from = to) {
  const value = useSharedValue(from)
  useEffect(() => {
    value.set(withTiming(to, how))
  }, [to, how, value])
  return value
}
