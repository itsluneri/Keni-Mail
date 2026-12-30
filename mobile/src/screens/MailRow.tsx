import { memo, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { short } from '../data/format.ts'
import { act, get, openRow, set, toggle, useApp, type Swipe } from '../data/store.ts'
import type { ThreadRow } from '../data/types.ts'
import { between, move } from '../theme/motion.ts'
import type { Role } from '../theme/palette.ts'
import { BIG, INSET, SEAM, SIDE, SMALL } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { CodeChip } from '../ui/Code.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Mark } from '../ui/Mark.tsx'
import { Marked } from '../ui/Marked.tsx'
import { Press } from '../ui/Press.tsx'
import { Ring } from '../ui/Ring.tsx'
import { Text } from '../ui/Text.tsx'
import { snap, thump, tick } from '../ui/buzz.ts'
import { soft } from '../ui/ease.ts'

const NONE: string[] = []

const SHAPE = soft(
  'backgroundColor',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
)
const SHOW = soft('opacity', 'transform')
const MOVE = soft('transform')
/** How far everything moves aside for the circle to tick. */
const STEP = 36

/** What a swipe does, and how it looks once it counts. */
export const SWIPES: Record<Swipe, { text: string; icon: IconName; back: Role; front: Role }> = {
  archive: { text: 'Archive', icon: 'archive', back: 'primary', front: 'onPrimary' },
  snooze: { text: 'Snooze', icon: 'clock', back: 'accent', front: 'onAccent' },
  read: { text: 'Read or unread', icon: 'read', back: 'accent', front: 'onAccent' },
  trash: { text: 'Delete', icon: 'trash', back: 'error', front: 'onError' },
  none: { text: 'Nothing', icon: 'nothing', back: 'soft', front: 'text' },
}

/** Does it, and says whether the row leaves the list for it. */
function swipe(how: Swipe, row: ThreadRow, back: () => void) {
  if (how === 'archive') void act([row.id], 'archive')
  if (how === 'trash') void act([row.id], 'trash')
  if (how === 'snooze') set({ sheet: { kind: 'snooze', ids: [row.id], onCancel: back } })
  if (how === 'read') {
    void act([row.id], row.unread ? 'read' : 'unread')
    back()
  }
}

type Props = {
  row: ThreadRow
  first: boolean
  last: boolean
  /** It is on its way out of the list. */
  gone?: boolean
  words?: string[]
  still?: boolean
}

export const MailRow = memo(function MailRow({
  row,
  first,
  last,
  gone,
  words = NONE,
  still,
}: Props) {
  const theme = useTheme()
  const { width } = useSafeAreaFrame()
  const right = useApp((s) => s.settings.right)
  const left = useApp((s) => s.settings.left)
  const selecting = useApp((s) => s.selected.length > 0)
  const selected = useApp((s) => s.selected.includes(row.id))
  const x = useSharedValue(0)
  /** Whether it is far enough to count, and the same as a movement for the colors. */
  const past = useSharedValue(0)
  const sure = useSharedValue(0)
  const moved = useRef(false)
  // What lies behind a row is only built while it is dragged.
  const [dragged, setDragged] = useState(false)
  const line = Math.min(96, width * 0.24)
  const fixed = selecting || still || row.role === 'drafts'

  // Undo brings it back while it may still be out of sight.
  useEffect(() => {
    if (gone || !x.get()) return
    x.set(withSpring(0, move.normal))
    sure.set(0)
    const timer = setTimeout(() => setDragged(false), 520)
    return () => clearTimeout(timer)
  }, [gone, x, sure])

  const back = () => {
    x.set(withSpring(0, move.normal))
    sure.set(withSpring(0, move.fast))
    setTimeout(() => setDragged(false), 520)
  }
  const done = (how: Swipe) => swipe(how, get().rows?.find((one) => one.id === row.id) ?? row, back)
  const start = () => {
    moved.current = true
    setDragged(true)
  }
  const stop = () => {
    setTimeout(() => (moved.current = false), 60)
    // Long enough to be back in its place.
    setTimeout(() => !moved.current && Math.abs(x.get()) < 1 && setDragged(false), 520)
  }

  const pan = usePanGesture({
    enabled: !fixed && !gone,
    activeOffsetX: [-14, 14],
    failOffsetY: [-12, 12],
    onActivate: () => {
      'worklet'
      scheduleOnRN(start)
    },
    onUpdate: ({ translationX }) => {
      'worklet'
      const how = translationX > 0 ? right : left
      // A side that does nothing only gives way a little.
      x.set(how === 'none' ? translationX / 8 : translationX)
      const now = how !== 'none' && Math.abs(translationX) > line ? 1 : 0
      if (now !== past.get()) {
        past.set(now)
        sure.set(withSpring(now, move.fast))
        scheduleOnRN(now ? snap : tick)
      }
    },
    onDeactivate: ({ translationX, velocityX, canceled }) => {
      'worklet'
      const how = translationX > 0 ? right : left
      const thrown =
        Math.abs(velocityX) > 900 && velocityX * translationX > 0 && Math.abs(translationX) > 32
      if (!canceled && how !== 'none' && (past.get() || thrown)) {
        if (how !== 'read')
          x.set(
            withSpring(Math.sign(translationX) * (width + 24), {
              ...move.normal,
              velocity: velocityX,
              overshootClamping: true,
            }),
          )
        sure.set(withSpring(1, move.fast))
        scheduleOnRN(done, how)
      } else {
        x.set(withSpring(0, { ...move.normal, velocity: velocityX }))
        sure.set(withSpring(0, move.fast))
      }
      past.set(0)
    },
    onFinalize: () => {
      'worklet'
      scheduleOnRN(stop)
    },
  })

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }))
  const over = selected || first ? BIG : SMALL
  const under = selected || last ? BIG : SMALL
  const color = selected ? theme.chosen : theme.card
  // It turns into a card of its own while it is dragged.
  const shape = {
    backgroundColor: color,
    borderTopLeftRadius: dragged ? BIG : over,
    borderTopRightRadius: dragged ? BIG : over,
    borderBottomLeftRadius: dragged ? BIG : under,
    borderBottomRightRadius: dragged ? BIG : under,
  }

  const press = () => {
    if (moved.current) return
    if (selecting) {
      tick()
      return toggle(row.id)
    }
    openRow(row)
  }
  return (
    <View style={styles.row}>
      {dragged && !fixed && right !== 'none' && (
        <Behind side={1} x={x} sure={sure} how={right} read={!row.unread} />
      )}
      {dragged && !fixed && left !== 'none' && (
        <Behind side={-1} x={x} sure={sure} how={left} read={!row.unread} />
      )}
      <GestureDetector gesture={pan}>
        <Animated.View collapsable={false} style={[styles.card, shape, SHAPE, slide]}>
          <Press
            // Always a button. In a browser another role would build everything in it anew.
            {...(selecting ? { state: { selected } } : {})}
            label={`${row.unread ? 'Unread, ' : ''}${row.sender}, ${row.subject}, ${short(row.date)}`}
            onPress={press}
            {...(row.role === 'drafts'
              ? {}
              : {
                  onLongPress: () => {
                    if (moved.current) return
                    thump()
                    toggle(row.id)
                  },
                })}
          >
            <RowFace row={row} words={words} selecting={selecting} selected={selected} />
          </Press>
          {!!row.code && (
            <Animated.View
              style={[styles.chip, { transform: [{ translateX: selecting ? STEP : 0 }] }, MOVE]}
            >
              <CodeChip code={row.code} color={selected ? 'card' : 'soft'} />
            </Animated.View>
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  )
})

/** The colored card that shows up where the row was. */
function Behind({
  side,
  x,
  sure,
  how,
  read,
}: {
  side: 1 | -1
  x: { get(): number }
  sure: { get(): number }
  how: Swipe
  read: boolean
}) {
  const theme = useTheme()
  const { icon, back, front } = SWIPES[how]
  const card = useAnimatedStyle(() => {
    const wide = Math.max(0, x.get() * side - SEAM * 2)
    return {
      width: wide,
      borderRadius: Math.min(BIG, wide / 2),
      backgroundColor: interpolateColor(
        between(sure.get(), 0, 1),
        [0, 1],
        [theme.soft, theme[back]],
      ),
    }
  })
  const faint = useAnimatedStyle(() => ({ opacity: 1 - between(sure.get(), 0, 0.6) }))
  const clear = useAnimatedStyle(() => ({ opacity: between(sure.get(), 0, 0.6) }))
  const grow = useAnimatedStyle(() => ({
    opacity: between(x.get() * side, 30, 60),
    transform: [{ scale: 0.9 + 0.25 * sure.get() }],
  }))
  const name = how === 'read' && read ? 'mail' : icon
  return (
    <Animated.View style={[styles.behind, side > 0 ? { left: 0 } : { right: 0 }, card]}>
      <Animated.View style={[styles.sign, grow]}>
        <Animated.View style={faint}>
          <Icon name={name} color={theme.dim} />
        </Animated.View>
        <Animated.View style={[styles.over, clear]}>
          <Icon name={name} color={theme[front]} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  )
}

/** What is written on a row. */
function RowFace({
  row,
  words = NONE,
  selecting = false,
  selected = false,
}: {
  row: ThreadRow
  words?: string[]
  selecting?: boolean
  selected?: boolean
}) {
  const theme = useTheme()
  const preview = useApp((s) => s.settings.preview)
  // The words are laid out once and then only pushed, that stays smooth in a long list.
  const aside = [
    selecting && styles.narrow,
    { transform: [{ translateX: selecting ? STEP : 0 }] },
    MOVE,
  ]
  return (
    <View style={[styles.face, !!row.code && styles.withCode]}>
      <Animated.View
        style={[
          styles.check,
          !!row.code && styles.checkOver,
          {
            opacity: selecting ? 1 : 0,
            transform: [{ translateX: selecting ? 0 : -20 }, { scale: selecting ? 1 : 0.6 }],
          },
          SHOW,
        ]}
      >
        <Ring on={selected} />
      </Animated.View>
      <View style={styles.words}>
        <View style={styles.line}>
          <Animated.View style={[styles.names, aside]}>
            <Text
              kind="strong"
              weight={row.unread ? 600 : 400}
              numberOfLines={1}
              style={styles.name}
            >
              {row.mine ? 'To ' : ''}
              <Marked text={row.sender} words={words} />
            </Text>
            {row.count > 1 && (
              <Text kind="small" color="faint" style={styles.count}>
                {row.count}
              </Text>
            )}
          </Animated.View>
          <View style={styles.space} />
          <Text kind="small" color="dim">
            {row.snoozed ? `Back ${short(row.snoozed)}` : short(row.date)}
          </Text>
        </View>
        <View style={styles.line}>
          <Animated.View style={[styles.subject, aside]}>
            <Text color={row.unread ? 'text' : 'dim'} numberOfLines={1}>
              <Marked text={row.subject} words={words} />
            </Text>
          </Animated.View>
          <Mark on={row.starred} width={20}>
            <Icon name="star" size={14} color={theme.dim} />
          </Mark>
          <Mark on={row.unread} width={14}>
            <View style={[styles.dot, { backgroundColor: theme.accent }]} />
          </Mark>
        </View>
        {preview && (
          <Animated.View style={aside}>
            <Text color="dim" numberOfLines={1}>
              <Marked text={row.snippet} words={words} />
            </Text>
          </Animated.View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  row: { marginHorizontal: SIDE, marginBottom: SEAM },
  card: { overflow: 'hidden' },
  behind: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sign: { width: 20, height: 20 },
  over: { position: 'absolute' },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: INSET,
    paddingVertical: 13,
  },
  withCode: { paddingBottom: 13 + 34 + 10 },
  chip: { position: 'absolute', left: INSET, bottom: 14 },
  /** Beside the words, and never inside of anything that could cut it off. */
  check: { position: 'absolute', left: INSET, top: 0, bottom: 0, justifyContent: 'center' },
  checkOver: { bottom: 34 + 10 },
  names: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  narrow: { marginRight: STEP },
  words: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center' },
  name: { flexShrink: 1 },
  count: { marginLeft: 6 },
  space: { flexGrow: 1, minWidth: 8 },
  subject: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
})
