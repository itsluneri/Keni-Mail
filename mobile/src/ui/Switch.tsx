import { useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated'
import { FADE, SWING } from '../theme/motion.ts'
import { useTheme } from '../theme/theme.tsx'
import { tick } from './buzz.ts'
import { quick } from './ease.ts'
import { Icon } from './Icon.tsx'

const SHOW = quick('opacity')

/** Android’s switch: the knob is small while it is off, grows when it is on and a bit more while it is held. */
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
    backgroundColor: withTiming(on ? theme.fill : theme.soft, FADE),
    borderColor: withTiming(on ? theme.fill : theme.faint, FADE),
  }))
  const size = (down ? 28 : on ? 24 : 16) / 28
  const knob = useAnimatedStyle(() => ({
    backgroundColor: withTiming(on ? theme.onFill : theme.dim, FADE),
    transform: [
      { translateX: withSpring(on ? 10 : -10, SWING) },
      { scale: withSpring(size, SWING) },
    ],
  }))
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={10}
      onPress={() => {
        tick()
        onChange()
      }}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]}>
          <Animated.View style={[{ opacity: on ? 1 : 0 }, SHOW]}>
            <Icon name="check" size={17} color={theme.fill} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  track: {
    width: 52,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knob: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
