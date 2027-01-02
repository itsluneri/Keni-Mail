import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { FADE, MOVE } from '../theme/motion.ts'

/**
 * Opens to the height of what is in it and closes again, both in the same movement. What stands in
 * it comes in the second half, once there is room for it, and is gone in the first half on the way back. What is closed isn’t there at all,
 * and `onGone` says when that has happened.
 */
export function Fold({
  open,
  still,
  onGone,
  style,
  children,
}: {
  open: boolean
  /** Starts open without a movement. */
  still?: boolean
  onGone?: () => void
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
      part.set(withTiming(1, MOVE))
      return seen.set(withDelay(FADE.duration, withTiming(1, FADE)))
    }
    seen.set(withTiming(0, FADE))
    part.set(
      withTiming(0, MOVE, (finished) => {
        'worklet'
        if (finished) scheduleOnRN(gone)
      }),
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
  const look = useAnimatedStyle(() => ({ opacity: seen.get() }))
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
