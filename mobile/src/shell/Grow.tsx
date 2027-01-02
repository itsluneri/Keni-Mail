import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { between, mix, TURN } from '../theme/motion.ts'
import { alpha } from '../theme/palette.ts'
import { CORNER, LIFT } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Landed } from './landed.ts'
import { smaller, usePull } from './pull.ts'
import { find, noted, places, taken, type Rect } from './stage.ts'

type Props = {
  open: boolean
  /** The name of the button. It is asked again before closing, it may have changed meanwhile. */
  from: string
  /** What the button looks like, with its word or folded up. */
  face: (wide: boolean) => ReactNode
  color: string
  /** It was pulled away. */
  onBack: () => void
  onGone: () => void
  children: ReactNode
}

/**
 * The page to write on grows out of the main button and turns back into it. Everything else comes
 * in from the side, see `Slide`.
 *
 * Nothing is laid out while it moves. The page always has its full size, is scaled to the width of
 * the button, and two frames that slide against each other cut off what hangs over below.
 */
export function Grow(props: Props) {
  const { from } = props
  // Nothing is drawn before it is known where the button stands. It would show up somewhere else for a moment.
  const [start, setStart] = useState<Rect | null | undefined>(() => places.get(from)?.())
  useEffect(() => {
    if (start === undefined) void find(from).then(setStart)
  }, [from, start])
  return start === undefined ? null : <Growing {...props} start={start} />
}

function Growing({
  open,
  from: place,
  face,
  color,
  onBack,
  onGone,
  children,
  start,
}: Props & { start: Rect | null }) {
  const theme = useTheme()
  const { width, height } = useSafeAreaFrame()
  const middle = { x: width * 0.06, y: height * 0.1, w: width * 0.88, h: height * 0.8 }
  const part = useSharedValue(0)
  const placed = start ?? middle
  const from = useSharedValue<Rect>(placed)
  /** 0 when there is no button to come from. It fades then. */
  const real = useSharedValue(start ? 1 : 0)
  /** Goes to 0 once it has landed, and the button takes over. */
  const there = useSharedValue(1)
  const closing = useRef(false)
  const { gesture, part: pulling, x: pulledX, y: pulledY } = usePull(open, onBack)
  const [landed, setLanded] = useState(false)
  /** The button to write goes up when a note comes, also while this is on its way back to it. */
  const lift = place === 'main' ? LIFT : 0

  const gone = () => {
    if (closing.current) onGone()
  }
  const drawn = useRef(false)
  /** Only sets off once the page is there. Until then it looks like the button it came from. */
  const begin = () => {
    if (drawn.current) return
    drawn.current = true
    if (!closing.current) part.set(withTiming(1, TURN))
  }
  useEffect(() => {
    let stale = false
    closing.current = !open
    if (open) {
      there.set(1)
      if (drawn.current) part.set(withTiming(1, TURN))
    } else
      void find(place).then((rect) => {
        if (stale) return
        from.set(rect ?? middle)
        real.set(rect ? 1 : 0)
        pulling.set(withTiming(0, TURN))
        pulledX.set(withTiming(0, TURN))
        pulledY.set(withTiming(0, TURN))
        // The keyboard leaves at the same moment, which takes the phone a moment.
        part.set(
          withDelay(
            40,
            withTiming(0, TURN, (landed) => {
              'worklet'
              if (!landed) return
              // The button is back first. Only then this goes, all at once: two things that look the same
              // must never fade into each other.
              taken.set(0)
              there.set(
                withDelay(
                  60,
                  withTiming(0, { duration: 0 }, (finished) => {
                    'worklet'
                    if (finished) scheduleOnRN(gone)
                  }),
                ),
              )
            }),
          ),
        )
      })
    return () => {
      stale = true
    }
    // Only opening and closing start a movement.
  }, [open])
  useAnimatedReaction(
    () => part.get() > 0.001,
    (away) => {
      taken.set(away ? 1 : 0)
    },
  )

  useAnimatedReaction(
    () => part.get() > 0.94,
    (now, before) => {
      if (now && !before) scheduleOnRN(setLanded, true)
    },
  )

  const page = useAnimatedStyle(() => {
    const p = part.get()
    const { x, y, w } = from.get()
    return {
      opacity: there.get() * (real.get() ? 1 : between(p, 0, 0.4)),
      transform: [
        { translateX: mix(x, 0, p) },
        { translateY: mix(y - lift * noted.get(), 0, p) },
        { scale: mix(w / width, 1, p) },
      ],
    }
  })
  /** How far below the page is cut off, and its corners, as if it wasn’t scaled. */
  const lower = useAnimatedStyle(() => {
    const p = part.get()
    const { w, h } = from.get()
    const round =
      p > 0.999
        ? pulling.get() < 0.001
          ? 0
          : CORNER
        : mix(h * 0.36, CORNER, between(p, 0, 0.4)) / mix(w / width, 1, p)
    return {
      borderBottomLeftRadius: round,
      borderBottomRightRadius: round,
      transform: [{ translateY: tall(p, w, h, width, height) - height }],
    }
  })
  const upper = useAnimatedStyle(() => {
    const p = part.get()
    const { w, h } = from.get()
    const round =
      p > 0.999
        ? pulling.get() < 0.001
          ? 0
          : CORNER
        : mix(h * 0.36, CORNER, between(p, 0, 0.4)) / mix(w / width, 1, p)
    return {
      borderTopLeftRadius: round,
      borderTopRightRadius: round,
      transform: [{ translateY: height - tall(p, w, h, width, height) }],
    }
  })
  /**
   * The color of the button lies on the page. It only turns see-through while the page is big already,
   * because small it would look like a smudge. The word is gone before that, and comes back after it.
   */
  const front = useAnimatedStyle(() => ({
    opacity: real.get() ? 1 - between(part.get(), 0.42, 0.72) : 0,
  }))
  /** It has its own size again, and stands in the middle of what can be seen. */
  const own = useAnimatedStyle(() => {
    const { w, h } = from.get()
    const big = width / w
    return {
      opacity: 1 - between(part.get(), 0.06, 0.3),
      transform: [{ translateY: (mix(h * big, height, part.get()) - h * big) / 2 }, { scale: big }],
    }
  })
  const veil = useAnimatedStyle(() => ({ opacity: part.get() }))
  /** Comes up behind the round corners before they turn square. */
  const behind = useAnimatedStyle(() => ({
    opacity: between(part.get(), 0.94, 0.998) * (1 - between(pulling.get(), 0, 0.05)),
  }))

  const pulled = useAnimatedStyle(() => ({
    transform: [
      { translateX: pulledX.get() },
      { translateY: pulledY.get() },
      { scale: smaller(pulling.get()) },
    ],
  }))

  const size = { width, height }
  return (
    // The lists can be used again as soon as the page is on its way back.
    <View style={[StyleSheet.absoluteFill, { pointerEvents: open ? 'auto' : 'none' }]} aria-modal>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.veil,
          { backgroundColor: alpha(theme.veil, theme.dark ? 0.5 : 0.16) },
          veil,
        ]}
      />
      <Animated.View
        style={[StyleSheet.absoluteFill, styles.veil, { backgroundColor: theme.sheet }, behind]}
      />
      <GestureDetector gesture={gesture}>
        <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, pulled]}>
          <Animated.View onLayout={begin} style={[styles.page, size, page]}>
            <Animated.View style={[styles.cut, size, lower]}>
              <Animated.View style={[styles.cut, size, { backgroundColor: theme.sheet }, upper]}>
                <View collapsable={false} style={[size, styles.inside]}>
                  <Landed.Provider value={landed}>{children}</Landed.Provider>
                </View>
                <Animated.View style={[styles.face, size, { backgroundColor: color }, front]}>
                  <Animated.View style={[styles.own, { width: placed.w, height: placed.h }, own]}>
                    {face(placed.w > 90)}
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

/**
 * How much of the page can be seen, as if it wasn’t scaled. Its lower edge goes straight from the one of the
 * button to the one of the screen, so the button is covered all the way.
 */
function tall(part: number, w: number, h: number, width: number, height: number) {
  'worklet'
  return mix(h, height, part) / mix(w / width, 1, part)
}

const styles = StyleSheet.create({
  page: { position: 'absolute', left: 0, top: 0, transformOrigin: 'left top' },
  cut: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  own: { transformOrigin: 'left top', justifyContent: 'center' },
  // Without this Android lifts the row on top of the page above the color of the button.
  inside: { isolation: 'isolate', zIndex: 0 },
  face: { position: 'absolute', left: 0, top: 0, zIndex: 1, pointerEvents: 'none' },
  veil: { pointerEvents: 'none' },
})
