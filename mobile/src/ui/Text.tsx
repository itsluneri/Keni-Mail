import { Platform, StyleSheet, Text as Plain, type TextProps, type TextStyle } from 'react-native'
import { useTheme } from '../theme/theme.tsx'
import type { Role } from '../theme/palette.ts'

export const FONTS = { 400: 'Inter400', 500: 'Inter500', 600: 'Inter600' } as const
export type Weight = keyof typeof FONTS

/** Size, line height, letter spacing and weight. */
const KINDS = {
  display: [32, 40, -0.6, 600],
  /** The subject of an open mail, and the names of pages. */
  title: [22, 28, -0.3, 600],
  /** Today, Yesterday and other headings. */
  head: [17, 24, -0.15, 600],
  strong: [16, 22, -0.1, 500],
  body: [16, 25, -0.05, 400],
  line: [15, 21, -0.05, 500],
  label: [14, 20, 0, 500],
  small: [13, 18, 0, 500],
  tiny: [11, 14, 0, 500],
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

// A browser would move words in the middle of a line down with it.
const styles = StyleSheet.create({
  middle: Platform.OS === 'web' ? {} : { textAlignVertical: 'center' },
})
