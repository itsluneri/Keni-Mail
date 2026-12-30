import { useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated'
import { TINT, move } from '../theme/motion.ts'
import { useTheme } from '../theme/theme.tsx'

/** The knob grows while it is held. */
export function Switch({
  on,
  label,
  onChange,
}: {
  on: boolean
  label: string
  onChange: () => void
}) {
  const theme = useTheme()
  const [down, setDown] = useState(false)
  const track = useAnimatedStyle(() => ({
    backgroundColor: withTiming(on ? theme.primary : theme.soft, TINT),
  }))
  const size = down ? 26 : on ? 24 : 20
  const knob = useAnimatedStyle(() => ({
    width: withSpring(size, move.fast),
    height: withSpring(size, move.fast),
    borderRadius: 14,
    backgroundColor: withTiming(on ? theme.onPrimary : theme.dim, TINT),
    transform: [{ translateX: withSpring(on ? 10 : -10, move.fast) }],
  }))
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={8}
      onPress={onChange}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={knob} />
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  track: {
    width: 50,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
