import { StyleSheet } from 'react-native'
import Animated, { interpolateColor, useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { useTheme } from '../theme/theme.tsx'
import { Icon } from '../ui/Icon.tsx'
import { arrow } from './pull.ts'

const SIZE = 46

/** Comes out of the edge next to the finger while one goes back. */
export function BackArrow() {
  const theme = useTheme()
  const { width, height } = useSafeAreaFrame()
  const place = useAnimatedStyle(() => {
    const side = arrow.side.get()
    const out = (SIZE + 10) * arrow.part.get() - SIZE
    return {
      opacity: arrow.part.get() > 0.01 ? 1 : 0,
      backgroundColor: interpolateColor(arrow.sure.get(), [0, 1], [theme.float, theme.fill]),
      transform: [
        { translateX: side > 0 ? out : width - SIZE - out },
        { translateY: Math.max(60, Math.min(height - 120, arrow.y.get() - SIZE / 2)) },
        // It points to the edge it came from.
        { scaleX: side },
      ],
    }
  })
  const quiet = useAnimatedStyle(() => ({ opacity: 1 - arrow.sure.get() }))
  const sure = useAnimatedStyle(() => ({ opacity: arrow.sure.get() }))
  return (
    <Animated.View style={[styles.arrow, place]}>
      <Animated.View style={[styles.sign, quiet]}>
        <Icon name="right" size={22} color={theme.text} />
      </Animated.View>
      <Animated.View style={[styles.sign, sure]}>
        <Icon name="right" size={22} color={theme.onFill} />
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  arrow: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
    boxShadow: '0 2px 8px rgba(0,0,0,0.14)',
  },
  sign: { position: 'absolute', transform: [{ scaleX: -1 }] },
})
