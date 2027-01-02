import { useEffect, useRef, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { MOVE, THROW } from '../theme/motion.ts'
import { alpha } from '../theme/palette.ts'
import { PANEL, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Text } from '../ui/Text.tsx'
import { useUnder } from './Nav.tsx'

/** Comes up from below. A tap beside it, a pull down or Back closes it, and it leaves the way it came. */
export function Sheet({
  open,
  title,
  onClose,
  onGone,
  children,
}: {
  open: boolean
  title?: string | undefined
  onClose: () => void
  onGone: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  const { height } = useSafeAreaFrame()
  const under = useUnder()
  const tall = useSharedValue(0)
  const down = useSharedValue(1)
  const drag = useSharedValue(0)
  const leaving = useRef(false)

  useEffect(() => {
    leaving.current = !open
    if (!open) down.set(withTiming(1, MOVE))
  }, [open, down])

  const gone = () => {
    if (leaving.current) onGone()
  }
  useAnimatedReaction(
    () => down.get(),
    (now, before) => {
      if (before !== null && now > before && now > 0.998) scheduleOnRN(gone)
    },
  )

  const pull = usePanGesture({
    activeOffsetY: 8,
    onUpdate: ({ translationY }) => {
      'worklet'
      drag.set(Math.max(0, translationY - 8))
    },
    onDeactivate: ({ translationY, velocityY }) => {
      'worklet'
      if (translationY > tall.get() * 0.3 || velocityY > 700) scheduleOnRN(onClose)
      else drag.set(withSpring(0, THROW))
    },
  })

  const panel = useAnimatedStyle(() => {
    const far = tall.get() + 8
    return {
      opacity: tall.get() ? 1 : 0,
      // Whatever it was pulled down already counts as a part of the way out.
      transform: [{ translateY: drag.get() + Math.max(0, far - drag.get()) * down.get() }],
    }
  })
  const veil = useAnimatedStyle(() => ({ opacity: 1 - down.get() }))

  return (
    <View style={[StyleSheet.absoluteFill, styles.stage]} aria-modal>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: alpha(theme.veil, theme.dark ? 0.55 : 0.22) },
          veil,
        ]}
      >
        <Pressable accessibilityLabel="Close" style={styles.fill} onPress={onClose} />
      </Animated.View>
      <GestureDetector gesture={pull}>
        <Animated.View
          onLayout={(event) => {
            const first = !tall.get()
            tall.set(event.nativeEvent.layout.height)
            if (first) down.set(withTiming(0, MOVE))
          }}
          style={[
            styles.panel,
            {
              backgroundColor: theme.base,
              maxHeight: height * 0.88,
              paddingBottom: under + 14,
            },
            panel,
          ]}
        >
          <View style={[styles.grip, { backgroundColor: theme.faint }]} />
          {!!title && (
            <Text kind="title" numberOfLines={2} style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          )}
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  stage: { justifyContent: 'flex-end' },
  fill: { flex: 1 },
  panel: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    borderTopLeftRadius: PANEL,
    borderTopRightRadius: PANEL,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginTop: 11, opacity: 0.6 },
  title: { paddingHorizontal: SIDE + 12, paddingTop: 16, paddingBottom: 14 },
})
