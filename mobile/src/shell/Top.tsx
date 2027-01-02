import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { between } from '../theme/motion.ts'
import type { Role } from '../theme/palette.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Text } from '../ui/Text.tsx'
import { Edge } from './Fade.tsx'

/** How far down the big title ends. */
const BIG = 62

/** The row at the top of a page. Whatever is below it fades out in front of it. */
export function Top({
  left,
  right,
  title,
  y,
  ground = 'sheet',
}: {
  left: ReactNode
  right?: ReactNode
  title?: string
  /** With it the title only shows once the big one is gone. */
  y?: SharedValue<number>
  ground?: Role
}) {
  const theme = useTheme()
  const { top } = useSafeAreaInsets()
  const small = useAnimatedStyle(() => {
    const p = y ? between(y.get(), BIG - 14, BIG + 6) : 1
    return { opacity: p, transform: [{ translateY: 8 * (1 - p) }] }
  })
  return (
    <View style={[styles.place, { paddingTop: top + 4, backgroundColor: theme[ground] }]}>
      <View style={styles.row}>
        {left}
        <Animated.View style={[styles.title, small]}>
          {!!title && (
            <Text kind="head" numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          )}
        </Animated.View>
        {right}
      </View>
      <Edge color={theme[ground]} style={styles.edge} />
    </View>
  )
}

/** The big title of a page. It moves away with it, and the small one in the row takes its place. */
export function Big({ title, text }: { title: string; text?: string }) {
  return (
    <View style={styles.big}>
      <Text kind="display" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
        {title}
      </Text>
      {!!text && (
        <Text weight={400} color="dim">
          {text}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  place: { zIndex: 2 },
  row: { height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5 },
  title: { flex: 1, paddingHorizontal: 8, pointerEvents: 'none' },
  // From the bottom: Android doesn’t count the room for the clock in when it measures from the top.
  edge: { position: 'absolute', left: 0, right: 0, bottom: -10, height: 10 },
  big: { paddingHorizontal: SIDE + 2, paddingTop: 22, paddingBottom: 22, gap: 4 },
})
