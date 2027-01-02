import { useEffect } from 'react'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { StyleSheet } from 'react-native'
import { useTheme } from '../theme/theme.tsx'

/** Goes around while something is on its way. */
export function Turning({ size = 18 }: { size?: number }) {
  const theme = useTheme()
  const turn = useSharedValue(0)
  useEffect(() => {
    turn.set(withRepeat(withTiming(360, { duration: 850, easing: Easing.linear }), -1))
  }, [turn])
  const look = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get()}deg` }] }))
  return (
    <Animated.View
      accessibilityLabel="On its way"
      style={[
        styles.ring,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: theme.soft,
          borderTopColor: theme.accent,
        },
        look,
      ]}
    />
  )
}

const styles = StyleSheet.create({ ring: { borderWidth: 2.5 } })
