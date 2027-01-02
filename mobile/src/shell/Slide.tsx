import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { between, TURN } from '../theme/motion.ts'
import { alpha, type Role } from '../theme/palette.ts'
import { CORNER } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Landed } from './landed.ts'
import { smaller, usePull } from './pull.ts'

/**
 * A page that comes in from the right. On the way out it gets smaller and leaves to where it came
 * from, no matter whether it was pulled, Back was pressed or its arrow was tapped.
 *
 * Its corners are round while it moves. Before they turn square, the same color comes up behind them,
 * so nobody sees that happen.
 */
export function Slide({
  open,
  covered = false,
  ground = 'page',
  onBack,
  onGone,
  children,
}: {
  open: boolean
  covered?: boolean
  /** The color of the page. */
  ground?: Role
  /** False means that it stays, because there was something else to go back to. */
  onBack: () => boolean | void
  onGone: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  const { width, height } = useSafeAreaFrame()
  const own = useSharedValue(0)
  const leaving = useRef(false)
  const { gesture, part, x, y, letGo } = usePull(open && !covered, () => {
    if (onBack() === false) letGo()
  })
  useEffect(() => {
    leaving.current = !open
    if (drawn.current || !open) own.set(withTiming(open ? 1 : 0, TURN))
    if (!open) part.set(withTiming(1, TURN))
    else letGo()
    // Only opening and closing start a movement.
  }, [open])
  const gone = () => {
    if (leaving.current) onGone()
  }
  const drawn = useRef(false)
  /** Only comes in once it is really there, or there would be an empty page first. */
  const begin = () => {
    if (drawn.current) return
    drawn.current = true
    if (!leaving.current) own.set(withTiming(1, TURN))
  }
  useAnimatedReaction(
    () => own.get(),
    (now, before) => {
      if (before !== null && now < before && now < 0.002) scheduleOnRN(gone)
    },
  )
  const [landed, setLanded] = useState(false)
  useAnimatedReaction(
    () => own.get() > 0.94,
    (now, before) => {
      if (now && !before) scheduleOnRN(setLanded, true)
    },
  )
  const behind = useAnimatedStyle(() => ({
    opacity: between(own.get(), 0.94, 0.998) * (1 - between(part.get(), 0, 0.05)),
  }))
  const look = useAnimatedStyle(() => {
    const still = own.get() > 0.999 && part.get() < 0.001
    return {
      borderRadius: still ? 0 : CORNER,
      transform: [
        { translateX: (width + 12) * (1 - own.get()) + x.get() },
        { translateY: y.get() },
        { scale: smaller(part.get()) },
      ],
    }
  })
  const veil = useAnimatedStyle(() => ({ opacity: own.get() * (1 - 0.35 * part.get()) }))
  return (
    <View
      style={[StyleSheet.absoluteFill, { pointerEvents: open ? 'auto' : 'none' }]}
      aria-hidden={covered}
      importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.veil,
          { backgroundColor: alpha(theme.veil, theme.dark ? 0.6 : 0.28) },
          veil,
        ]}
      />
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.veil, { backgroundColor: theme[ground] }, behind]}
      />
      <GestureDetector gesture={gesture}>
        <Animated.View
          collapsable={false}
          onLayout={begin}
          style={[styles.page, { width, height }, look]}
        >
          <Landed.Provider value={landed}>{children}</Landed.Provider>
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  page: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
    borderCurve: 'continuous',
    isolation: 'isolate',
  },
  veil: { pointerEvents: 'none' },
})
