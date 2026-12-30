import { useEffect, useRef, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useSafeAreaInsets, useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { fade, move } from '../theme/motion.ts'
import { PANEL, TEXT } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Text } from '../ui/Text.tsx'

/** Comes up from below. A tap beside it, a pull down or Back closes it. */
export function Sheet({
  open,
  title,
  onClose,
  onGone,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  onGone: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  const { height } = useSafeAreaFrame()
  const { bottom } = useSafeAreaInsets()
  const tall = useSharedValue(0)
  const down = useSharedValue(1)
  const drag = useSharedValue(0)
  const leaving = useRef(false)

  useEffect(() => {
    leaving.current = !open
    if (!open) down.set(withSpring(1, fade.normal))
  }, [open, down])

  const gone = () => {
    if (leaving.current) onGone()
  }
  useAnimatedReaction(
    () => down.get(),
    (now, before) => {
      if (before !== null && now > before && now > 0.995) scheduleOnRN(gone)
    },
  )

  const pull = usePanGesture({
    activeOffsetY: 6,
    onUpdate: ({ translationY }) => {
      'worklet'
      // Up it barely gives way.
      drag.set(translationY > 0 ? translationY : translationY / 12)
    },
    onDeactivate: ({ translationY, velocityY }) => {
      'worklet'
      if (translationY > tall.get() * 0.35 || velocityY > 700) scheduleOnRN(onClose)
      else drag.set(withSpring(0, move.normal))
    },
  })

  const panel = useAnimatedStyle(() => ({
    opacity: tall.get() ? 1 : 0,
    transform: [{ translateY: Math.max(-24, drag.get() + (tall.get() + 24) * down.get()) }],
  }))
  const veil = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - Math.min(1, Math.max(0, down.get()))),
  }))

  return (
    <View style={[StyleSheet.absoluteFill, styles.stage]} aria-modal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.veil, veil]}>
        <Pressable accessibilityLabel="Close" style={styles.fill} onPress={onClose} />
      </Animated.View>
      <GestureDetector gesture={pull}>
        <Animated.View
          onLayout={(event) => {
            const first = !tall.get()
            tall.set(event.nativeEvent.layout.height)
            if (first) down.set(withSpring(0, move.normal))
          }}
          style={[styles.panel, { backgroundColor: theme.panel, maxHeight: height * 0.88 }, panel]}
        >
          <View style={[styles.grip, { backgroundColor: theme.faint }]} />
          <Text kind="title" style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <View style={[styles.inside, { paddingBottom: bottom + 16 }]}>{children}</View>
          <View style={[styles.under, { backgroundColor: theme.panel }]} />
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  stage: { justifyContent: 'flex-end' },
  fill: { flex: 1 },
  veil: { backgroundColor: '#000' },
  panel: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    borderTopLeftRadius: PANEL,
    borderTopRightRadius: PANEL,
  },
  grip: { alignSelf: 'center', width: 32, height: 4, borderRadius: 2, marginTop: 10 },
  title: { paddingHorizontal: TEXT, paddingTop: 14, paddingBottom: 14 },
  inside: { paddingHorizontal: 12, flexShrink: 1 },
  /** Fills the gap when it is pulled up a little. */
  under: { position: 'absolute', left: 0, right: 0, top: '100%', height: 40 },
})
