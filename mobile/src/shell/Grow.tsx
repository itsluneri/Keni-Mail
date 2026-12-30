import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { between, grow, mix } from '../theme/motion.ts'
import { useTheme } from '../theme/theme.tsx'
import { CORNER } from './pull.ts'
import { find, taken, type Rect } from './stage.ts'

/**
 * The page to write on grows out of the main button and turns back into it. Everything else comes
 * in from the side, see `Slide`.
 *
 * Nothing is laid out while it moves. The page always has its full size, is scaled to the width of
 * the button, and two frames that slide against each other cut off what hangs over below.
 */
export function Grow({
  open,
  from: place,
  face,
  color,
  onGone,
  children,
}: {
  open: boolean
  /** The name of the button. It is asked again before closing, it may have changed meanwhile. */
  from: string
  /** What the button looks like. */
  face: ReactNode
  color: string
  onGone: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  const { width, height } = useSafeAreaFrame()
  const middle = { x: width * 0.06, y: height * 0.1, w: width * 0.88, h: height * 0.8 }
  const part = useSharedValue(0)
  const from = useSharedValue<Rect>(middle)
  /** 0 when there is no button to come from. It fades then. */
  const real = useSharedValue(1)
  /** Goes to 0 once it has landed, and the button takes over. */
  const there = useSharedValue(1)
  const [placed, setPlaced] = useState<Rect | null>(null)
  const closing = useRef(false)

  const gone = () => {
    if (closing.current) onGone()
  }
  useEffect(() => {
    let stale = false
    void find(place).then((rect) => {
      if (stale) return
      from.set(rect ?? middle)
      real.set(rect ? 1 : 0)
      closing.current = !open
      if (open) {
        setPlaced(rect ?? middle)
        there.set(1)
        part.set(withTiming(1, grow.open))
      } else
        part.set(
          withTiming(0, grow.close, (landed) => {
            'worklet'
            if (!landed) return
            there.set(
              withTiming(0, { duration: 90 }, (finished) => {
                'worklet'
                if (finished) scheduleOnRN(gone)
              }),
            )
          }),
        )
    })
    return () => {
      stale = true
    }
    // Only opening and closing start a movement.
  }, [open])
  useAnimatedReaction(
    () => part.get() > 0.03,
    (away) => {
      taken.set(away ? 1 : 0)
    },
  )

  const page = useAnimatedStyle(() => {
    const p = part.get()
    const { x, y, w } = from.get()
    return {
      opacity: there.get() * (real.get() ? 1 : between(p, 0, 0.4)),
      transform: [
        { translateX: mix(x, 0, p) },
        { translateY: mix(y, 0, p) },
        { scale: mix(w / width, 1, p) },
      ],
    }
  })
  /** How far below the page is cut off, and its corners, as if it wasn’t scaled. */
  const lower = useAnimatedStyle(() => {
    const p = part.get()
    const { w, h } = from.get()
    const round = p > 0.999 ? 0 : mix(h / 2, CORNER, between(p, 0, 0.4)) / mix(w / width, 1, p)
    return {
      borderBottomLeftRadius: round,
      borderBottomRightRadius: round,
      transform: [{ translateY: mix((h * width) / w, height, p) - height }],
    }
  })
  const upper = useAnimatedStyle(() => {
    const p = part.get()
    const { w, h } = from.get()
    const round = p > 0.999 ? 0 : mix(h / 2, CORNER, between(p, 0, 0.4)) / mix(w / width, 1, p)
    return {
      borderTopLeftRadius: round,
      borderTopRightRadius: round,
      transform: [{ translateY: height - mix((h * width) / w, height, p) }],
    }
  })
  /** The button lies on top and turns see-through, early, or its bright color would flash. */
  const front = useAnimatedStyle(() => ({
    opacity: real.get() ? 1 - between(part.get(), 0.06, 0.36) : 0,
  }))
  /** It has its own size again, and stands in the middle of what can be seen. */
  const own = useAnimatedStyle(() => {
    const { w, h } = from.get()
    const big = width / w
    return {
      transform: [{ translateY: (mix(h * big, height, part.get()) - h * big) / 2 }, { scale: big }],
    }
  })
  const veil = useAnimatedStyle(() => ({ opacity: 0.5 * part.get() }))

  const size = { width, height }
  return (
    // The lists can be used again as soon as the page is on its way back.
    <View style={[StyleSheet.absoluteFill, { pointerEvents: open ? 'auto' : 'none' }]} aria-modal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.veil, veil]} />
      {placed && (
        <Animated.View style={[styles.page, size, page]}>
          <Animated.View style={[styles.cut, size, lower]}>
            <Animated.View style={[styles.cut, size, { backgroundColor: theme.page }, upper]}>
              <View style={size}>{children}</View>
              <Animated.View style={[styles.face, size, { backgroundColor: color }, front]}>
                <Animated.View style={[styles.own, { width: placed.w, height: placed.h }, own]}>
                  {face}
                </Animated.View>
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { position: 'absolute', left: 0, top: 0, transformOrigin: 'left top' },
  cut: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  own: { transformOrigin: 'left top', justifyContent: 'center' },
  face: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
  veil: { backgroundColor: '#000', pointerEvents: 'none' },
})
