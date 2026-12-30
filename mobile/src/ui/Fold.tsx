import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { move } from '../theme/motion.ts'

/** The room opens first, and what belongs in it comes in once it fits. Closing is the other way around. */
const COME = { duration: 240, easing: Easing.out(Easing.cubic) }
const LEAVE = { duration: 110 }

/**
 * Opens to the height of what is in it and closes again. What is closed isn’t there at all,
 * and `onGone` says when that has happened.
 */
export function Fold({
  open,
  still,
  onGone,
  side = 0,
  style,
  children,
}: {
  open: boolean
  /** Starts open without a movement. */
  still?: boolean
  onGone?: () => void
  /** Comes in from this far on the right, for cards. */
  side?: number
  style?: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const [there, setThere] = useState(open)
  if (open && !there) setThere(true)
  // What starts open has no height of its own until it closes for the first time. Going back to
  // that later doesn’t work on a phone, so from then on it always follows the measured height.
  const [free, setFree] = useState(open && !!still)
  if (free && !open) setFree(false)

  const part = useSharedValue(free ? 1 : 0)
  const seen = useSharedValue(free ? 1 : 0)
  const high = useSharedValue(0)
  const measured = useRef(false)
  const wanted = useRef(open)

  const gone = () => {
    if (wanted.current) return
    measured.current = false
    setThere(false)
    onGone?.()
  }
  const go = () => {
    if (wanted.current) {
      part.set(withSpring(1, move.page))
      return seen.set(withDelay(110, withTiming(1, COME)))
    }
    seen.set(withTiming(0, LEAVE))
    part.set(
      withDelay(
        50,
        withSpring(0, move.page, (finished) => {
          'worklet'
          if (finished) scheduleOnRN(gone)
        }),
      ),
    )
  }
  useEffect(() => {
    if (wanted.current === open) return
    wanted.current = open
    // Without a height there is nothing to open to. It starts as soon as that is known.
    if (!open || measured.current) go()
    // Only opening and closing start a movement.
  }, [open])

  const frame = useAnimatedStyle(() => ({ height: high.get() * part.get() }))
  const look = useAnimatedStyle(() => ({
    opacity: seen.get(),
    transform: [{ translateX: side * (1 - seen.get()) }],
  }))
  if (!there) return null
  return (
    <Animated.View style={free ? [styles.frame, style] : [styles.frame, style, frame]}>
      <Animated.View
        style={free ? undefined : [styles.inside, look]}
        onLayout={(event) => {
          high.set(event.nativeEvent.layout.height)
          if (measured.current) return
          measured.current = true
          if (wanted.current && !free) go()
        }}
      >
        {children}
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  // Inside of a closed frame a phone would squeeze it to no height at all, and then there is
  // nothing to open to. Out of the flow it always has the height it needs.
  inside: { position: 'absolute', left: 0, right: 0, top: 0 },
})
