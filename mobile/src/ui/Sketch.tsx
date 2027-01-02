import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { LEAD, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'

const THINK = { duration: 1100, easing: Easing.inOut(Easing.ease) }

/** Where something will stand, while it is on its way. It waits a moment, most things are faster. */
function useThinking() {
  const part = useSharedValue(0)
  useEffect(() => {
    part.set(withDelay(200, withRepeat(withTiming(1, THINK), -1, true)))
  }, [part])
  return useAnimatedStyle(() => ({ opacity: part.get() === 0 ? 0 : 0.55 + 0.45 * part.get() }))
}

/** Rows of a list. */
export function Sketch() {
  const theme = useTheme()
  const look = useThinking()
  const bar = (width: `${number}%`, key: string) => (
    <View key={key} style={[styles.bar, { width, backgroundColor: theme.inner }]} />
  )
  return (
    <Animated.View aria-hidden style={[styles.rows, look]}>
      {[38, 52, 30, 46, 34, 42].map((name, n) => (
        <View key={n} style={styles.row}>
          {bar(`${name}%`, 'name')}
          {bar(`${92 - ((n * 13) % 31)}%`, 'text')}
        </View>
      ))}
    </Animated.View>
  )
}

/** The lines of a mail. */
export function Lines() {
  const theme = useTheme()
  const look = useThinking()
  return (
    <Animated.View aria-hidden style={[styles.lines, look]}>
      {(['72%', '88%', '46%'] as const).map((width) => (
        <View key={width} style={[styles.bar, { width, backgroundColor: theme.inner }]} />
      ))}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  rows: { paddingTop: 50, paddingLeft: LEAD, paddingRight: SIDE },
  row: { height: 69, justifyContent: 'center', gap: 11 },
  lines: { paddingHorizontal: SIDE, paddingVertical: 20, gap: 13 },
  bar: { height: 12, borderRadius: 6 },
})
