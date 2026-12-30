import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { hush, useApp, type Toast } from '../data/store.ts'
import { between, fade, move } from '../theme/motion.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Press } from '../ui/Press.tsx'
import { Text } from '../ui/Text.tsx'
import { useNav } from './Nav.tsx'
import { useKept } from './kept.ts'

/** The note at the bottom. A new one takes the place of the last. */
export function Toasts() {
  const toast = useApp((s) => s.toast)
  const [kept, forget] = useKept(toast)
  if (!kept) return null
  return <Note key={kept.id} toast={kept} open={toast?.id === kept.id} onGone={forget} />
}

function Note({ toast, open, onGone }: { toast: Toast; open: boolean; onGone: () => void }) {
  const theme = useTheme()
  const high = useNav()
  const part = useSharedValue(0)
  const leaving = useRef(false)

  useEffect(() => {
    leaving.current = !open
    part.set(withSpring(open ? 1 : 0, open ? move.normal : fade.normal))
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
      if (before !== null && now < before && now < 0.01) scheduleOnRN(gone)
    },
  )
  const look = useAnimatedStyle(() => ({
    opacity: between(part.get(), 0, 0.5),
    transform: [
      { translateY: 28 * (1 - part.get()) },
      { scale: 0.92 + 0.08 * Math.min(1.05, part.get()) },
    ],
  }))
  return (
    <View style={[styles.place, { bottom: high + 6 }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[styles.note, !toast.run && styles.plain, { backgroundColor: theme.note }, look]}
      >
        <View style={styles.words}>
          <Text color="onNote" numberOfLines={2}>
            {toast.text}
          </Text>
        </View>
        {toast.run && (
          <Press
            onPress={() => {
              hush(toast.id)
              toast.run?.()
            }}
            radius={24}
            held={24}
            sink={0.94}
            slop={6}
            ink={theme.onNote}
          >
            <View style={styles.action}>
              <Text kind="label" weight={600} color="onNote">
                {toast.label}
              </Text>
            </View>
          </Press>
        )}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  note: {
    maxWidth: 420,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingLeft: 20,
    paddingRight: 4,
    borderRadius: 24,
    boxShadow: '0 10px 30px rgba(0,0,0,0.22)',
  },
  plain: { paddingRight: 20 },
  words: { flexShrink: 1, justifyContent: 'center', paddingVertical: 10 },
  action: { flex: 1, justifyContent: 'center', paddingHorizontal: 16 },
})
