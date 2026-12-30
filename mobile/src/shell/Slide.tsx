import { useEffect, useRef, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { move } from '../theme/motion.ts'
import { CORNER, pulled, usePull, type Pull } from './pull.ts'
import { PASS } from './stage.ts'

/** A page that comes in from the right, solid, while what was there moves aside a little. */
export function Slide({
  open,
  part,
  pull,
  under,
  covered = false,
  onBack,
  onGone,
  children,
}: {
  open: boolean
  part: SharedValue<number>
  pull: Pull
  /** How far another page has come in over this one. */
  under?: SharedValue<number>
  covered?: boolean
  onBack: () => void
  onGone: () => void
  children: ReactNode
}) {
  const { width, height } = useSafeAreaFrame()
  const own = useSharedValue(0)
  const leaving = useRef(false)
  const gesture = usePull(pull, open, onBack)
  useEffect(() => {
    leaving.current = !open
    own.set(withSpring(open ? 1 : 0, move.page))
  }, [open, own])
  const gone = () => {
    if (!leaving.current) return
    pull.part.set(0)
    pull.x.set(0)
    pull.y.set(0)
    onGone()
  }
  useAnimatedReaction(
    () => own.get(),
    (now, before) => {
      part.set(now)
      if (before !== null && now < before && now < 0.004) scheduleOnRN(gone)
    },
  )
  const look = useAnimatedStyle(() => {
    const moved = pulled(pull, width, height)
    const still = own.get() > 0.999 && pull.part.get() < 0.001 && !(under && under.get() > 0.001)
    return {
      borderRadius: still ? 0 : CORNER,
      transform: [
        { translateX: width * (1 - own.get() - PASS * (under?.get() ?? 0)) + moved.x },
        { translateY: moved.y },
        { scale: moved.scale },
      ],
    }
  })
  const veil = useAnimatedStyle(() => ({ opacity: 0.4 * own.get() }))
  return (
    <View
      style={StyleSheet.absoluteFill}
      aria-hidden={covered}
      importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.veil, veil]} />
      <GestureDetector gesture={gesture}>
        <Animated.View collapsable={false} style={[styles.page, { width, height }, look]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', transformOrigin: 'left top' },
  veil: { backgroundColor: '#000', pointerEvents: 'none' },
})
