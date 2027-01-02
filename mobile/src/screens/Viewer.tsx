import { useEffect, useRef, useState } from 'react'
import { FlatList, Image, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import type { Attachment } from '../data/types.ts'
import { usePhoto } from '../data/usePhoto.ts'
import { set, useApp, type State } from '../data/store.ts'
import { useKept } from '../shell/kept.ts'
import { FADE, THROW } from '../theme/motion.ts'
import { Icon } from '../ui/Icon.tsx'
import { Press } from '../ui/Press.tsx'
import { Text } from '../ui/Text.tsx'

const leave = () => set({ looking: null })

function Photo({ file, size }: { file: Attachment; size: { width: number; height: number } }) {
  const photo = usePhoto(file)
  return photo ? <Image source={photo} resizeMode="contain" style={size} /> : null
}

/** Pictures on the whole screen. One goes through them sideways, and a pull down closes them. */
export function Viewer() {
  const looking = useApp((s) => s.looking)
  const [kept, forget] = useKept(looking)
  if (!kept) return null
  return <Show {...kept} open={!!looking} onGone={forget} />
}

function Show({
  files,
  at,
  open,
  onGone,
}: NonNullable<State['looking']> & { open: boolean; onGone: () => void }) {
  const { width, height } = useSafeAreaFrame()
  const { top } = useSafeAreaInsets()
  const [now, setNow] = useState(at)
  const part = useSharedValue(0)
  const down = useSharedValue(0)
  const leaving = useRef(false)
  useEffect(() => {
    leaving.current = !open
    part.set(withTiming(open ? 1 : 0, FADE))
  }, [open, part])
  const gone = () => {
    if (leaving.current) onGone()
  }
  useAnimatedReaction(
    () => part.get(),
    (is, before) => {
      if (before !== null && is < before && is < 0.01) scheduleOnRN(gone)
    },
  )
  const pull = usePanGesture({
    activeOffsetY: [-14, 14],
    failOffsetX: [-12, 12],
    onUpdate: ({ translationY }) => {
      'worklet'
      down.set(translationY)
    },
    onDeactivate: ({ translationY, velocityY }) => {
      'worklet'
      if (Math.abs(translationY) > 110 || Math.abs(velocityY) > 900) scheduleOnRN(leave)
      else down.set(withSpring(0, THROW))
    },
  })
  const ground = useAnimatedStyle(() => ({
    opacity: part.get() * (1 - Math.min(0.7, Math.abs(down.get()) / 500)),
  }))
  const look = useAnimatedStyle(() => ({
    opacity: part.get(),
    transform: [{ translateY: down.get() }],
  }))
  const head = useAnimatedStyle(() => ({
    opacity: part.get() * (1 - Math.min(1, Math.abs(down.get()) / 60)),
  }))
  return (
    <View style={StyleSheet.absoluteFill} aria-modal>
      <Animated.View style={[StyleSheet.absoluteFill, styles.ground, ground]} />
      <GestureDetector gesture={pull}>
        <Animated.View collapsable={false} style={[StyleSheet.absoluteFill, look]}>
          <FlatList
            horizontal
            pagingEnabled
            data={files}
            keyExtractor={(one) => one.id}
            initialScrollIndex={at}
            getItemLayout={(_, n) => ({ length: width, offset: width * n, index: n })}
            showsHorizontalScrollIndicator={false}
            onScroll={({ nativeEvent: { contentOffset } }) =>
              setNow(Math.min(files.length - 1, Math.max(0, Math.round(contentOffset.x / width))))
            }
            scrollEventThrottle={32}
            renderItem={({ item }) => (
              <View style={[styles.page, { width, height }]}>
                <Photo file={item} size={{ width, height }} />
              </View>
            )}
          />
        </Animated.View>
      </GestureDetector>
      <Animated.View style={[styles.head, { top: top + 4 }, head]}>
        <Press label="Close" onPress={leave} radius={22} ink="#FFFFFF" color="#00000000">
          <View style={styles.close}>
            <Icon name="close" size={22} color="#FFFFFF" />
          </View>
        </Press>
        <Text color="onFill" numberOfLines={1} style={styles.name}>
          {files[now]?.name}
        </Text>
        {files.length > 1 && (
          <Text color="onFill" style={styles.count}>{`${now + 1} of ${files.length}`}</Text>
        )}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  ground: { backgroundColor: '#0B0B0D' },
  page: { alignItems: 'center', justifyContent: 'center' },
  head: {
    position: 'absolute',
    left: 6,
    right: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1 },
  count: { opacity: 0.6, fontVariant: ['tabular-nums'] },
})
