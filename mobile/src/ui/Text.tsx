import { StyleSheet, Text as Plain, type TextProps, type TextStyle } from 'react-native'
import { useTheme } from '../theme/theme.tsx'
import type { Role } from '../theme/palette.ts'

export const FONTS = { 400: 'Inter400', 500: 'Inter500', 600: 'Inter600' } as const
type Weight = keyof typeof FONTS

/** Size, line height, letter spacing and weight. */
const KINDS = {
  display: [28, 34, -0.7, 600],
  headline: [22, 29, -0.5, 600],
  title: [17, 24, -0.35, 600],
  strong: [16, 22, -0.25, 400],
  body: [16, 25, -0.15, 400],
  line: [14, 20, -0.1, 400],
  label: [14, 20, -0.1, 500],
  small: [13, 18, -0.05, 400],
} as const satisfies Record<string, [number, number, number, Weight]>

export type Kind = keyof typeof KINDS

export function typeOf(kind: Kind, weight?: Weight): TextStyle {
  const [fontSize, lineHeight, letterSpacing, own] = KINDS[kind]
  return {
    fontFamily: FONTS[weight ?? own],
    fontSize,
    lineHeight,
    letterSpacing,
    includeFontPadding: false,
  }
}

type Props = TextProps & { kind?: Kind; weight?: Weight; color?: Role }

export function Text({ kind = 'line', weight, color = 'text', style, ...rest }: Props) {
  const theme = useTheme()
  return (
    <Plain
      maxFontSizeMultiplier={1.3}
      {...rest}
      style={[typeOf(kind, weight), styles.middle, { color: theme[color] }, style]}
    />
  )
}

const styles = StyleSheet.create({ middle: { textAlignVertical: 'center' } })
