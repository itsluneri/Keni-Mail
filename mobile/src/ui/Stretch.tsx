import type { ComponentProps, ReactNode } from 'react'
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'

type Reads = Pick<SharedValue<number>, 'get'>

/**
 * A rounded card that moves and changes its width without anything being laid out again. Two frames of
 * the same size slide against each other: the outer one cuts off on the left, the inner one on the right.
 */
export function Stretch({
  x,
  w,
  most,
  high,
  radius,
  color,
  style,
  look,
  children,
}: {
  x: Reads
  w: Reads
  /** It never gets wider than this. */
  most: number
  high: number
  radius: number
  color?: string
  style?: StyleProp<ViewStyle>
  /** More that moves, like its color. */
  look?: ComponentProps<typeof Animated.View>['style']
  children?: ReactNode
}) {
  const outer = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }))
  const inner = useAnimatedStyle(() => ({ transform: [{ translateX: w.get() - most }] }))
  const size = { width: most, height: high, borderRadius: radius }
  return (
    <Animated.View collapsable={false} style={[styles.cut, size, style, outer]}>
      <Animated.View
        collapsable={false}
        style={[styles.cut, size, color ? { backgroundColor: color } : null, look, inner]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  cut: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'hidden',
    borderCurve: 'continuous',
    pointerEvents: 'none',
  },
})
