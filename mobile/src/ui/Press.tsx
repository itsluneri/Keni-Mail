import { useState, type ReactNode, type Ref } from 'react'
import {
  Platform,
  Pressable,
  StyleSheet,
  type AccessibilityRole,
  type AccessibilityState,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Animated from 'react-native-reanimated'
import { alpha } from '../theme/palette.ts'
import { useTheme } from '../theme/theme.tsx'
import { pop, quick } from './ease.ts'
import { justSwiped } from './swiped.ts'
import type { ViewRef } from './refs.ts'

export type Corners = readonly [number, number, number, number]

export type PressProps = {
  onPress?: () => void
  onLongPress?: () => void
  /** The corner at rest, and while a finger is on it. Four of them go around from the top left. */
  radius?: number | Corners
  held?: number
  /** The color of what stands on it, for the ripple. */
  ink?: string
  color?: string
  label?: string
  role?: AccessibilityRole
  state?: AccessibilityState
  disabled?: boolean
  /** How small it gets while a finger is on it. */
  sink?: number
  style?: StyleProp<ViewStyle>
  /** Grows the touch area without growing the look. */
  slop?: number
  children?: ReactNode
  ref?: Ref<ViewRef>
}

/** Anything that can be tapped. It ripples on Android, and its corners give way under the finger. */
export function Press({
  onPress,
  onLongPress,
  radius = 0,
  held,
  ink,
  color,
  label,
  role = 'button',
  state,
  disabled,
  sink = 1,
  style,
  slop,
  children,
  ref,
}: PressProps) {
  const theme = useTheme()
  const [down, setDown] = useState(false)
  const tint = ink ?? theme.text
  const all: Corners = typeof radius === 'number' ? [radius, radius, radius, radius] : radius
  const [a, b, c, d] = down && held !== undefined ? [held, held, held, held] : all
  const shape = {
    borderTopLeftRadius: a,
    borderTopRightRadius: b,
    borderBottomRightRadius: c,
    borderBottomLeftRadius: d,
    backgroundColor: color ?? alpha(tint, 0),
    transform: [{ scale: down ? sink : 1 }],
  }
  return (
    <Animated.View ref={ref} style={[styles.clip, style, shape, down ? DOWN : UP]}>
      <Pressable
        accessibilityRole={role}
        accessibilityLabel={label}
        accessibilityState={{ ...state, disabled }}
        disabled={disabled}
        hitSlop={slop}
        onPress={() => {
          if (!justSwiped()) onPress?.()
        }}
        onLongPress={onLongPress}
        delayLongPress={320}
        onPressIn={() => setDown(true)}
        onPressOut={() => setDown(false)}
        unstable_pressDelay={40}
        android_ripple={{ color: alpha(tint, 0.12), foreground: true }}
        style={styles.fill}
      >
        {children}
        {Platform.OS !== 'android' && <Veil on={down} color={tint} />}
      </Pressable>
    </Animated.View>
  )
}

/** Where there is no ripple. */
function Veil({ on, color }: { on: boolean; color: string }) {
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: color, pointerEvents: 'none' },
        { opacity: on ? 0.1 : 0 },
        quick('opacity'),
      ]}
    />
  )
}

const LOOK = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
  'backgroundColor',
] as const
const DOWN = quick(...LOOK, 'transform')
const UP = pop(...LOOK)

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  fill: { flexGrow: 1 },
})
