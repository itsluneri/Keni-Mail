import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { hush, useApp, type Toast } from '../data/store.ts'
import { MOVE } from '../theme/motion.ts'
import { ANSWER } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Press } from '../ui/Press.tsx'
import { Text } from '../ui/Text.tsx'
import { useUnder } from './Nav.tsx'
import { useKept } from './kept.ts'
import { noted } from './stage.ts'

const HIGH = 52

/** The note at the bottom, as wide as the screen. A new one takes the place of the last. */
export function Toasts() {
  const toast = useApp((s) => s.toast)
  const [kept, forget] = useKept(toast)
  if (!kept) return null
  return <Note key={kept.id} toast={kept} open={toast?.id === kept.id} onGone={forget} />
}

function Note({ toast, open, onGone }: { toast: Toast; open: boolean; onGone: () => void }) {
  const theme = useTheme()
  const under = useUnder()
  // Settings and their pages have nothing at the bottom that it would cover.
  const low = useApp((s) => !!s.sub || (s.settingsOpen && !s.open))
  const part = useSharedValue(0)
  const leaving = useRef(false)

  useEffect(() => {
    leaving.current = !open
    part.set(withTiming(open ? 1 : 0, MOVE))
    noted.set(withTiming(open ? 1 : 0, MOVE))
  }, [open, part])
  useEffect(() => {
    const timer = setTimeout(() => hush(toast.id), toast.ms)
    return () => clearTimeout(timer)
  }, [toast])

  const gone = () => {
    if (leaving.current) onGone()
  }
  useAnimatedReaction(
    () => part.get(),
    (now, before) => {
      if (before !== null && now < before && now < 0.002) scheduleOnRN(gone)
    },
  )
  const look = useAnimatedStyle(() => ({
    opacity: part.get(),
    transform: [{ translateY: 20 * (1 - part.get()) }],
  }))
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.note,
        { bottom: under + (low ? 12 : ANSWER + 8), backgroundColor: theme.primary },
        look,
      ]}
    >
      <View style={styles.says}>
        <Text color="onPrimary" numberOfLines={1}>
          {toast.text}
        </Text>
      </View>
      {toast.run && (
        <Press
          label={toast.label}
          ink={theme.action}
          color={theme.primary}
          radius={14}
          onPress={() => {
            hush(toast.id)
            toast.run?.()
          }}
        >
          <View style={styles.action}>
            <Text weight={600} color="action" numberOfLines={1}>
              {toast.label}
            </Text>
          </View>
        </Press>
      )}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  note: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: HIGH,
    flexDirection: 'row',
    borderRadius: 16,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  // Both are as high as the note and have the same type, so their words stand on one line.
  says: { flex: 1, height: HIGH, justifyContent: 'center', paddingLeft: 18 },
  action: { height: HIGH, justifyContent: 'center', paddingHorizontal: 20 },
})
