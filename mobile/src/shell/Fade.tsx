import { LinearGradient } from 'expo-linear-gradient'
import type { StyleProp, ViewStyle } from 'react-native'
import { alpha } from '../theme/palette.ts'

/** The page dissolves behind whatever floats at the bottom, so nothing runs into it. */
export function Fade({ color, style }: { color: string; style?: StyleProp<ViewStyle> }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[alpha(color, 0), alpha(color, 0.9), color]}
      locations={[0, 0.42, 0.7]}
      style={style}
    />
  )
}
