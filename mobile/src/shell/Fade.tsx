import { LinearGradient } from 'expo-linear-gradient'
import type { StyleProp, ViewStyle } from 'react-native'
import { alpha } from '../theme/palette.ts'

/** The page dissolves behind whatever floats at the bottom, so nothing runs into it. */
export function Fade({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[alpha(color, 0), alpha(color, 0.86), color]}
      locations={[0, 0.55, 0.9]}
      style={style}
    />
  )
}

/** The same at the top, below a row that stays. */
export function Edge({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  return <LinearGradient pointerEvents="none" colors={[color, alpha(color, 0)]} style={style} />
}
