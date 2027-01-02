import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { goTab, useApp, write, type Tab } from '../data/store.ts'
import { between, MOVE, TOUCH } from '../theme/motion.ts'
import type { Role } from '../theme/palette.ts'
import { FAB, LIFT, NAV, SIDE, WRITE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Press } from '../ui/Press.tsx'
import { Stretch } from '../ui/Stretch.tsx'
import { Text } from '../ui/Text.tsx'
import { useGlide } from '../ui/useGlide.ts'
import { folded, folding, noted, places, taken } from './stage.ts'

const TABS: { tab: Tab; icon: IconName; label: string }[] = [
  { tab: 'inbox', icon: 'inbox', label: 'Mail' },
  { tab: 'needs', icon: 'needs', label: 'Needs you' },
  { tab: 'search', icon: 'search', label: 'Search' },
]

/** Lists listen here to jump to their top when their tab is tapped again. */
export const tops = new Map<Tab, () => void>()

/** What lies below everything, down to the edge of the screen. */
export const useUnder = () => useSafeAreaInsets().bottom

/** The pages at the bottom, all the way from one side to the other. */
export function Nav() {
  const under = useUnder()
  return (
    <View style={[styles.nav, { height: NAV + under, paddingBottom: under }]}>
      {TABS.map((one) => (
        <Page key={one.tab} {...one} />
      ))}
    </View>
  )
}

function Page({ tab, icon, label }: (typeof TABS)[number]) {
  const theme = useTheme()
  const here = useApp((s) => s.tab === tab)
  const waiting = useApp((s) => (tab === 'needs' ? s.counts.needs : 0))
  const part = useGlide(here ? 1 : 0, TOUCH)
  // The card grows out of the icon to both sides.
  const card = useAnimatedStyle(() => ({ opacity: between(part.get(), 0, 0.4) }))
  const wide = useDerivedValue(() => 30 + 34 * part.get())
  const from = useDerivedValue(() => (64 - wide.get()) / 2)
  const on = useAnimatedStyle(() => ({ opacity: part.get() }))
  const off = useAnimatedStyle(() => ({ opacity: 1 - part.get() }))
  return (
    <Press
      role="tab"
      label={waiting ? `${label}, ${waiting}` : label}
      state={{ selected: here }}
      onPress={() => (here ? tops.get(tab)?.() : goTab(tab))}
      // Its card comes by itself. A second one under the finger would only be in its way.
      plain
      radius={20}
      style={styles.page}
    >
      <View style={styles.inside}>
        <View style={styles.sign}>
          <Animated.View style={[StyleSheet.absoluteFill, card]}>
            <Stretch x={from} w={wide} most={64} high={32} radius={16} color={theme.tone} />
          </Animated.View>
          <Animated.View style={off}>
            <Icon name={icon} size={23} color={theme.dim} />
          </Animated.View>
          <Animated.View style={[styles.over, on]}>
            <Icon name={icon} size={23} color={theme.onTone} />
          </Animated.View>
          {waiting > 0 && (
            <View style={[styles.count, { backgroundColor: theme.fill, borderColor: theme.page }]}>
              <Text kind="tiny" weight={600} color="onFill" maxFontSizeMultiplier={1}>
                {waiting}
              </Text>
            </View>
          )}
        </View>
        <Text kind="small" color={here ? 'text' : 'dim'} maxFontSizeMultiplier={1.1}>
          {label}
        </Text>
      </View>
    </Press>
  )
}

/** Folds the button to write while somebody reads on, and opens it on the way back up. */
export function useFolding() {
  const last = useSharedValue(0)
  return useAnimatedScrollHandler({
    onScroll: ({ contentOffset: { y } }) => {
      const by = y - last.get()
      if (Math.abs(by) < 6 && y > 8) return
      last.set(y)
      const to = y > 24 && by > 0 ? 1 : 0
      if (to === folding.get()) return
      folding.set(to)
      folded.set(withTiming(to, MOVE))
    },
  })
}

/** What the button loses when it folds. */
const LESS = WRITE - FAB
/** How far the icon is from the edge when it stands there alone. */
const ALONE = (FAB - 22) / 2

/** Writes a new mail. Its right side stays where it is, the left one comes in when it folds. */
export function Write() {
  const theme = useTheme()
  const picking = useApp((s) => s.selected.length > 0)
  const away = useGlide(picking ? 1 : 0)
  const { width, height } = useSafeAreaFrame()
  const under = useUnder()
  useEffect(() => {
    places.set('main', () => {
      const w = folding.get() ? FAB : WRITE
      return { x: width - SIDE - w, y: height - under - NAV - SIDE - FAB, w, h: FAB }
    })
    return () => void places.delete('main')
  }, [width, height, under])
  const box = useAnimatedStyle(() => ({
    opacity: (1 - taken.get()) * (1 - away.get()),
    transform: [{ translateY: -LIFT * noted.get() }],
  }))
  const left = useAnimatedStyle(() => ({ transform: [{ translateX: LESS * folded.get() }] }))
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: -LESS * folded.get() }] }))
  const word = useAnimatedStyle(() => ({ opacity: 1 - between(folded.get(), 0, 0.5) }))
  // What stands on it is in its middle, like on the page that grows out of it. When it folds, the icon has
  // to end up in the middle of what is left.
  const inset = useSharedValue(ALONE)
  const face = useAnimatedStyle(() => ({
    transform: [{ translateX: (LESS + ALONE - inset.get()) * folded.get() }],
  }))
  return (
    <Animated.View style={[styles.write, { pointerEvents: picking ? 'none' : 'box-none' }, box]}>
      <Animated.View collapsable={false} style={[styles.cut, left]}>
        <Animated.View collapsable={false} style={[styles.cut, right]}>
          <Press
            label="Write a mail"
            onPress={() => write()}
            radius={19}
            color={theme.fill}
            ink={theme.onFill}
            style={styles.fill}
          >
            <Animated.View style={[styles.face, face]}>
              <View
                style={styles.both}
                onLayout={({ nativeEvent: { layout } }) => inset.set(layout.x)}
              >
                <Icon name="write" size={22} color={theme.onFill} />
                <Animated.View style={word}>
                  <Word text="Write" />
                </Animated.View>
              </View>
            </Animated.View>
          </Press>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  )
}

const Word = ({ text, color = 'onFill' }: { text: string; color?: Role }) => (
  <Text kind="strong" weight={600} color={color} numberOfLines={1} maxFontSizeMultiplier={1.15}>
    {text}
  </Text>
)

/** What stands on a main button, or on one beside it. The page to write on starts out as this. */
export function MainFace({
  icon,
  label,
  color = 'onFill',
}: {
  icon?: IconName | undefined
  label?: string | undefined
  color?: Role
}) {
  const theme = useTheme()
  return (
    <View style={styles.main}>
      <View style={styles.both}>
        {icon && <Icon name={icon} size={22} color={theme[color]} />}
        {!!label && <Word text={label} color={color} />}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  nav: { flexDirection: 'row', paddingHorizontal: 8 },
  page: { flex: 1, marginVertical: 2 },
  inside: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  sign: { width: 64, height: 32, alignItems: 'center', justifyContent: 'center' },
  over: { position: 'absolute' },
  count: {
    position: 'absolute',
    left: 36,
    top: -3,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 3,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  write: { position: 'absolute', right: SIDE, bottom: SIDE, width: WRITE, height: FAB },
  cut: {
    width: WRITE,
    height: FAB,
    borderRadius: 19,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  face: { width: WRITE, height: FAB, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  both: { flexDirection: 'row', alignItems: 'center', gap: 9 },
})
