import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { between } from '../theme/motion.ts'
import { EDGE, ROUND, TOP } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Count } from '../ui/Count.tsx'
import { Swap } from '../ui/Swap.tsx'
import { Text } from '../ui/Text.tsx'

export const useTop = () => useSafeAreaInsets().top + TOP

/** The row with the round buttons. The title shows up between them once the big one is gone. */
export function Top({
  left,
  middle,
  right,
  title,
  chosen,
  y,
  at = 34,
  bare,
}: {
  left: ReactNode
  /** Takes all the room beside the button, instead of a title. */
  middle?: ReactNode
  right?: ReactNode
  title?: string
  chosen?: number
  y?: SharedValue<number>
  /** How far down the big title ends. */
  at?: number
  /** Without a ground of its own. */
  bare?: boolean
}) {
  const theme = useTheme()
  const { top } = useSafeAreaInsets()
  const small = useAnimatedStyle(() => {
    const p = y ? between(y.get(), at - 6, at + 16) : 1
    return { opacity: p, transform: [{ translateY: 8 * (1 - p) }] }
  })
  return (
    <View style={[styles.top, { paddingTop: top + 8 }, !bare && { backgroundColor: theme.page }]}>
      {left}
      {middle ?? (
        <>
          <Animated.View style={[styles.title, small]}>
            {!!title && (
              <Heading title={title} {...(chosen ? { chosen } : {})} kind="title" rise={8} />
            )}
          </Animated.View>
          {right ?? <View style={styles.empty} />}
        </>
      )}
    </View>
  )
}

type Heading = {
  title: string
  /** How many are selected. That takes the place of the title. */
  chosen?: number
  /** Stands quietly behind the title. */
  number?: number
}

/** The title of a page. It changes as a whole, and only the number moves while that counts. */
function Heading({
  title,
  chosen = 0,
  number = 0,
  kind,
  rise,
}: Heading & { kind: 'display' | 'title'; rise: number }) {
  return (
    <Swap id={chosen ? 'chosen' : title} rise={rise} align="flex-start">
      <View style={[styles.words, { gap: kind === 'title' ? 5 : 9 }]}>
        {chosen > 0 && <Count value={chosen} kind={kind} />}
        <Text kind={kind} numberOfLines={1} accessibilityRole="header" style={styles.shrink}>
          {chosen ? 'selected' : title}
        </Text>
        {!chosen && number > 0 && <Count value={number} kind={kind} weight={400} color="faint" />}
      </View>
    </Swap>
  )
}

/** The big title. It moves away with the list. */
export function Big(heading: Heading) {
  return (
    <View style={styles.big}>
      <Heading {...heading} kind="display" rise={14} />
    </View>
  )
}

const styles = StyleSheet.create({
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: EDGE,
    paddingBottom: 10,
    pointerEvents: 'box-none',
  },
  title: { flex: 1, height: ROUND, justifyContent: 'center', pointerEvents: 'none' },
  empty: { width: ROUND },
  big: { paddingHorizontal: EDGE, paddingBottom: 22 },
  words: { flexDirection: 'row', alignItems: 'center' },
  shrink: { flexShrink: 1 },
})
