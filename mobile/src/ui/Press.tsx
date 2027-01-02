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
import { quick } from './ease.ts'
import { justSwiped } from './swiped.ts'
import type { ViewRef } from './refs.ts'

export type PressProps = {
  onPress?: () => void
  onLongPress?: (() => void) | undefined
  radius?: number
  /** The color of what stands on it. It gets a touch of that while a finger is on it. */
  ink?: string
  color?: string
  label?: string | undefined
  role?: AccessibilityRole
  state?: AccessibilityState | undefined
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  /** Grows the touch area without growing the look. */
  slop?: number
  children?: ReactNode
  ref?: Ref<ViewRef>
}

/** Anything that can be tapped. It only gets a little darker under the finger, nothing ever shrinks. */
export function Press({
  onPress,
  onLongPress,
  radius = 0,
  ink,
  color,
  label,
  role = 'button',
  state,
  disabled,
  style,
  slop,
  children,
  ref,
}: PressProps) {
  const theme = useTheme()
  const [down, setDown] = useState(false)
  const tint = ink ?? theme.text
  return (
    <Animated.View
      ref={ref}
      style={[
        styles.clip,
        style,
        { borderRadius: radius, backgroundColor: color ?? alpha(theme.sheet, 0) },
        TINT,
      ]}
    >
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
        android_ripple={{ color: alpha(tint, 0.1), foreground: true }}
        style={styles.fill}
      >
        {children}
        {Platform.OS !== 'android' && (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: tint, pointerEvents: 'none', opacity: down ? 0.07 : 0 },
              SHADE,
            ]}
          />
        )}
      </Pressable>
    </Animated.View>
  )
}

const TINT = quick('backgroundColor')
const SHADE = quick('opacity')

const styles = StyleSheet.create({
  clip: { overflow: 'hidden', borderCurve: 'continuous' },
  fill: { flexGrow: 1 },
})
