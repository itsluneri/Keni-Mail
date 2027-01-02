import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, View, useWindowDimensions, type LayoutRectangle } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { between, MOVE } from '../theme/motion.ts'
import { alpha, type Role } from '../theme/palette.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Stretch } from './Stretch.tsx'
import type { ScrollRef } from './refs.ts'
import { Text } from './Text.tsx'

export type Word = { value: string; text: string; icon?: IconName; number?: number }

const LOOKS = {
  /** A blue line below the word, for the accounts. */
  line: { high: 46, gap: 0, pad: 12, edge: 4 },
  /** A gray card behind it, for mailboxes and pages. */
  card: { high: 54, gap: 2, pad: 15, edge: 8 },
} as const

/**
 * Words in one row, and one of them is chosen. What marks it glides from one to the other, and the
 * row moves along so that it stands in the middle. The words themselves never change their size.
 */
export function Words({
  items,
  on,
  onPick,
  look,
  ground,
  end,
}: {
  items: Word[]
  on: string
  onPick: (value: string) => void
  look: keyof typeof LOOKS
  ground: Role
  /** Comes after the last word. */
  end?: ReactNode
}) {
  const theme = useTheme()
  const { high, gap, pad, edge } = LOOKS[look]
  const { width: window } = useWindowDimensions()
  const row = useRef<ScrollRef>(null)
  const wide = useRef(window)
  const spots = useRef(new Map<string, LayoutRectangle>())
  const x = useSharedValue(0)
  const w = useSharedValue(0)
  const far = useSharedValue(0)
  const rest = useSharedValue(0)
  const [there, setThere] = useState(false)

  const go = (still: boolean) => {
    const spot = spots.current.get(on)
    if (!spot) return
    const put = (value: number) => (still ? value : withTiming(value, MOVE))
    x.set(put(spot.x))
    w.set(put(spot.width))
    row.current?.scrollTo({
      x: Math.max(0, spot.x + spot.width / 2 - wide.current / 2),
      animated: !still,
    })
    setThere(true)
  }
  useEffect(() => go(!there), [on])

  const onScroll = useAnimatedScrollHandler({
    onScroll: ({ contentOffset, contentSize, layoutMeasurement }) => {
      far.set(contentOffset.x)
      rest.set(contentSize.width - layoutMeasurement.width - contentOffset.x)
    },
  })
  const inset = look === 'line' ? pad : 0
  const from = useDerivedValue(() => x.get() + inset)
  const wider = useDerivedValue(() => Math.max(0, w.get() - inset * 2))
  const before = useAnimatedStyle(() => ({ opacity: between(far.get(), 0, 16) }))
  const after = useAnimatedStyle(() => ({ opacity: between(rest.get(), 0, 16) }))
  const clear = alpha(theme[ground], 0)
  return (
    <View style={styles.fill} onLayout={(event) => (wide.current = event.nativeEvent.layout.width)}>
      <Animated.ScrollView
        ref={row}
        horizontal
        bounces={false}
        overScrollMode="never"
        onScroll={onScroll}
        onContentSizeChange={(all) => rest.set(all - wide.current - far.get())}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.row, { paddingHorizontal: edge }]}
      >
        {there && (
          <Stretch
            x={from}
            w={wider}
            most={Math.max(window, 420)}
            high={look === 'line' ? 6 : 36}
            radius={look === 'line' ? 2 : 18}
            color={look === 'line' ? theme.accent : theme.soft}
            style={look === 'line' ? styles.line : styles.card}
          />
        )}
        {items.map(({ value, text, icon, number }, n) => {
          const here = value === on
          const front: Role = here ? 'text' : 'dim'
          return (
            <View
              key={value}
              style={{ marginLeft: n ? gap : 0 }}
              onLayout={({ nativeEvent: { layout } }) => {
                spots.current.set(value, layout)
                if (here) go(true)
              }}
            >
              <Press
                role="tab"
                label={number ? `${text}, ${number}` : text}
                state={{ selected: here }}
                onPress={() => onPick(value)}
                // The card glides here. Another one waiting for it would look like two of them.
                plain
                radius={18}
                slop={(high - 36) / 2}
              >
                <View style={[styles.word, { paddingHorizontal: pad }]}>
                  {icon && <Icon name={icon} size={18} color={theme[front]} />}
                  <Text color={front} numberOfLines={1} maxFontSizeMultiplier={1.15}>
                    {text}
                  </Text>
                  {!!number && (
                    <Text kind="small" color={here ? 'dim' : 'faint'} maxFontSizeMultiplier={1.15}>
                      {number}
                    </Text>
                  )}
                </View>
              </Press>
            </View>
          )
        })}
        {end}
      </Animated.ScrollView>
      <Animated.View style={[styles.fade, { left: 0 }, before]}>
        <LinearGradient
          colors={[theme[ground], clear]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.fill}
        />
      </Animated.View>
      <Animated.View style={[styles.fade, { right: 0 }, after]}>
        <LinearGradient
          colors={[clear, theme[ground]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.fill}
        />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { alignItems: 'center', minWidth: '100%' },
  word: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 7 },
  /** In the middle of the row, however high that is. */
  card: { top: '50%', marginTop: -18 },
  /** Only its upper half can be seen, so it is round at the top and straight at the bottom. */
  line: { top: 'auto', bottom: -3.5 },
  fade: { position: 'absolute', top: 0, bottom: 0, width: 28, pointerEvents: 'none' },
})
