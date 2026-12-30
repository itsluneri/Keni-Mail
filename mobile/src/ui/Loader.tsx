import { useEffect } from 'react'
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { useTheme } from '../theme/theme.tsx'

const Shape = Animated.createAnimatedComponent(Path)

/** How many bumps a shape has, and how deep they go. */
const SHAPES = [
  [9, 0.07],
  [5, 0.07],
  [2, 0.2],
  [8, 0.08],
  [4, 0.13],
  [3, 0.1],
] as const
const POINTS = 72
const EACH = 650

/** Material’s loader: one soft shape turns into the next. */
export function Loader({
  size = 48,
  color,
  now,
}: {
  size?: number
  color?: string
  /** Shows at once. Otherwise it waits a moment, because most things are there before that. */
  now?: boolean
}) {
  const theme = useTheme()
  const time = useSharedValue(0)
  const frame = useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet'
    time.set(time.get() + (timeSincePreviousFrame ?? 16))
  }, false)
  useEffect(() => {
    frame.setActive(true)
    return () => frame.setActive(false)
  }, [frame])

  const props = useAnimatedProps(() => {
    const turns = time.get() / EACH
    const at = Math.floor(turns)
    const left = turns - at
    // Quick at first, then it settles.
    const part = 1 - Math.pow(1 - left, 4)
    const [bumpsA, deepA] = SHAPES[at % SHAPES.length]!
    const [bumpsB, deepB] = SHAPES[(at + 1) % SHAPES.length]!
    const spin = (at + part) * (Math.PI / 2.4) + turns * 0.5
    let d = ''
    for (let i = 0; i < POINTS; i++) {
      const angle = (i / POINTS) * Math.PI * 2
      const a = (1 + deepA * Math.cos(bumpsA * angle)) / (1 + deepA)
      const b = (1 + deepB * Math.cos(bumpsB * angle)) / (1 + deepB)
      const r = 19 * (a + (b - a) * part)
      const x = 24 + r * Math.cos(angle + spin)
      const y = 24 + r * Math.sin(angle + spin)
      d += `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`
    }
    return { d: `${d}Z` }
  })
  const seen = useSharedValue(now ? 1 : 0)
  useEffect(() => {
    seen.set(withDelay(260, withTiming(1, { duration: 160 })))
  }, [seen])
  const look = useAnimatedStyle(() => ({ opacity: seen.get() }))
  return (
    <Animated.View style={look}>
      <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Loading">
        <Shape animatedProps={props} fill={color ?? theme.text} />
      </Svg>
    </Animated.View>
  )
}
