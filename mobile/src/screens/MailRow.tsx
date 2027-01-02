import { memo, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { short } from '../data/format.ts'
import { act, askSnooze, get, openRow, toggle, useApp, type Swipe } from '../data/store.ts'
import type { ThreadRow } from '../data/types.ts'
import { between, FADE, MOVE, THROW } from '../theme/motion.ts'
import type { Role } from '../theme/palette.ts'
import { LEAD, SIDE, TILE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { CodeChip } from '../ui/Code.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Mark } from '../ui/Mark.tsx'
import { Marked } from '../ui/Marked.tsx'
import { Press } from '../ui/Press.tsx'
import { Stretch } from '../ui/Stretch.tsx'
import { Text } from '../ui/Text.tsx'
import { snap, thump, tick } from '../ui/buzz.ts'
import { quick } from '../ui/ease.ts'

const NONE: string[] = []
/** The card below a row that is picked stays this far from the edges. */
const INSET = 6
/** The icon and the word behind a row. */
const SIGN = 60

/** What a swipe does, and how it looks once it counts. */
export const SWIPES: Record<Swipe, { text: string; icon: IconName; back: Role; front: Role }> = {
  archive: { text: 'Archive', icon: 'archive', back: 'primary', front: 'onPrimary' },
  snooze: { text: 'Snooze', icon: 'clock', back: 'fill', front: 'onFill' },
  read: { text: 'Read', icon: 'read', back: 'fill', front: 'onFill' },
  trash: { text: 'Trash', icon: 'trash', back: 'danger', front: 'onDanger' },
  none: { text: 'Nothing', icon: 'nothing', back: 'soft', front: 'text' },
}

function swipe(how: Swipe, row: ThreadRow, back: () => void) {
  if (how === 'archive') void act([row.id], 'archive')
  if (how === 'trash') void act([row.id], 'trash')
  if (how === 'snooze') askSnooze([row.id], back)
  if (how === 'read') {
    void act([row.id], row.unread ? 'read' : 'unread')
    back()
  }
}

type Props = {
  row: ThreadRow
  /** The first one below a heading has no line above it. */
  first: boolean
  /** It is on its way out of the list. */
  gone?: boolean
  words?: string[]
}

export const MailRow = memo(function MailRow({ row, first, gone, words = NONE }: Props) {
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
  const fixed = selecting || row.role === 'drafts'

  // Undo brings it back while it may still be out of sight.
  useEffect(() => {
    if (gone || !x.get()) return
    x.set(withTiming(0, MOVE))
    sure.set(0)
    const timer = setTimeout(() => setDragged(false), 400)
    return () => clearTimeout(timer)
  }, [gone, x, sure])

  const back = () => {
    x.set(withTiming(0, MOVE))
    sure.set(withTiming(0, FADE))
    setTimeout(() => setDragged(false), 400)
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
        sure.set(withTiming(now, FADE))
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
          x.set(withSpring(Math.sign(translationX) * width, { ...THROW, velocity: velocityX }))
        sure.set(withTiming(1, FADE))
        scheduleOnRN(done, how)
      } else {
        x.set(withSpring(0, THROW))
        sure.set(withTiming(0, FADE))
      }
      past.set(0)
    },
    onFinalize: () => {
      'worklet'
      scheduleOnRN(stop)
    },
  })
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }))

  const pick = () => {
    if (moved.current || row.role === 'drafts') return
    if (selecting) tick()
    else thump()
    toggle(row.id)
  }
  const press = () => {
    if (moved.current) return
    if (selecting) return pick()
    openRow(row)
  }
  return (
    <View>
      {dragged && !fixed && right !== 'none' && (
        <Behind side={1} x={x} sure={sure} how={right} read={!row.unread} />
      )}
      {dragged && !fixed && left !== 'none' && (
        <Behind side={-1} x={x} sure={sure} how={left} read={!row.unread} />
      )}
      <GestureDetector gesture={pan}>
        <Animated.View collapsable={false} style={[{ backgroundColor: theme.sheet }, slide]}>
          {!first && <View style={[styles.line, { backgroundColor: theme.line }]} />}
          <Press
            radius={TILE}
            color={selected ? theme.pick : theme.sheet}
            state={selecting ? { selected } : undefined}
            label={`${row.unread ? 'Unread, ' : ''}${row.sender}, ${row.subject}, ${short(row.date)}`}
            onPress={press}
            onLongPress={row.role === 'drafts' ? undefined : pick}
            style={styles.card}
          >
            <RowFace row={row} words={words} selecting={selecting} selected={selected} />
          </Press>
          {/* A tap on what stands in front picks it, like on the computer. */}
          {row.role !== 'drafts' && (
            <Press
              label={`Pick ${row.subject}`}
              role="checkbox"
              state={{ checked: selected }}
              onPress={pick}
              radius={TILE}
              style={styles.front}
            />
          )}
          {!!row.code && (
            <View style={styles.chip}>
              <CodeChip code={row.code} />
            </View>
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
  const { icon, text, back, front } = SWIPES[how]
  const { width } = useSafeAreaFrame()
  const [high, setHigh] = useState(0)
  const wide = useDerivedValue(() => Math.max(0, x.get() * side - INSET * 2))
  const from = useDerivedValue(() => (side > 0 ? INSET : width - INSET - wide.get()))
  const tint = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(sure.get(), [0, 1], [theme.inner, theme[back]]),
  }))
  // In the middle of what can be seen of the card.
  const middle = useAnimatedStyle(() => ({
    opacity: between(x.get() * side, 44, 72),
    transform: [{ translateX: width - wide.get() / 2 - SIGN / 2 }],
  }))
  const faint = useAnimatedStyle(() => ({ opacity: 1 - sure.get() }))
  const clear = useAnimatedStyle(() => ({ opacity: sure.get() }))
  const face = (color: Role) => (
    <View style={styles.sign}>
      <Icon name={how === 'read' && read ? 'mail' : icon} size={22} color={theme[color]} />
      <Text kind="tiny" color={color}>
        {how === 'read' && read ? 'Unread' : text}
      </Text>
    </View>
  )
  return (
    <View style={styles.behind} onLayout={({ nativeEvent: { layout } }) => setHigh(layout.height)}>
      <Stretch x={from} w={wide} most={width} high={high} radius={TILE} look={tint}>
        <Animated.View style={[styles.middle, middle]}>
          <View>
            <Animated.View style={faint}>{face('dim')}</Animated.View>
            <Animated.View style={[styles.over, clear]}>{face(front)}</Animated.View>
          </View>
        </Animated.View>
      </Stretch>
    </View>
  )
}

const SHOW = quick('opacity')

/** What is written on a row. The settings show some of them too. */
export function RowFace({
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
  const logos = useApp((s) => s.settings.logos)
  const fresh = row.unread
  const front = fresh ? 'text' : 'dim'
  const when = row.snoozed || row.leaves
  return (
    <View style={[styles.face, !!row.code && styles.withCode]}>
      <View style={styles.mark}>
        <Mark
          site={logos ? row.site : ''}
          fresh={fresh}
          risky={row.verdict !== 'ok'}
          picking={selecting}
          picked={selected}
          under={selected ? theme.pick : theme.sheet}
        />
      </View>
      <View style={styles.top}>
        <Text
          kind="strong"
          weight={fresh ? 600 : 500}
          color={front}
          numberOfLines={1}
          style={styles.name}
        >
          {row.mine ? 'To ' : ''}
          <Marked text={row.sender} words={words} />
        </Text>
        {row.count > 1 && (
          <Text kind="small" weight={600} color={fresh ? 'accent' : 'dim'} style={styles.count}>
            {row.count}
          </Text>
        )}
        <View style={styles.space} />
        {row.files && <Icon name="attach" size={15} color={theme.faint} />}
        <Animated.View
          style={[{ opacity: row.starred ? 1 : 0 }, !row.starred && styles.none, SHOW]}
        >
          <Icon name="star" size={15} color={theme.gold} />
        </Animated.View>
        <Text kind="small" color={fresh ? 'dim' : 'faint'} style={styles.time}>
          {when ? `${row.leaves ? 'Leaves' : 'Back'} ${short(when)}` : short(row.date)}
        </Text>
      </View>
      <View style={styles.what}>
        <Text weight={fresh ? 600 : 500} color={front} numberOfLines={1} style={styles.name}>
          <Marked text={row.subject} words={words} />
        </Text>
        {preview === 'short' && (
          <Text weight={400} color={fresh ? 'dim' : 'faint'} numberOfLines={1} style={styles.rest}>
            <Marked text={row.snippet} words={words} />
          </Text>
        )}
      </View>
      {preview === 'long' && (
        <Text weight={400} color={fresh ? 'dim' : 'faint'} numberOfLines={1}>
          <Marked text={row.snippet} words={words} />
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  /** From the names to the time. */
  line: { position: 'absolute', top: 0, left: LEAD, right: SIDE, height: 1 },
  card: { marginHorizontal: INSET, marginVertical: 1 },
  front: { position: 'absolute', left: INSET, top: 1, bottom: 1, width: LEAD - INSET - 4 },
  behind: { position: 'absolute', left: 0, right: 0, top: 3, bottom: 3, overflow: 'hidden' },
  middle: { width: SIGN, height: '100%', justifyContent: 'center' },
  sign: { width: SIGN, alignItems: 'center', gap: 2 },
  over: { position: 'absolute' },
  face: {
    paddingLeft: LEAD - INSET,
    paddingRight: SIDE - INSET,
    paddingVertical: 12,
    gap: 2,
  },
  withCode: { paddingBottom: 12 + 34 + 9 },
  chip: { position: 'absolute', left: LEAD, bottom: 13 },
  mark: { position: 'absolute', left: (LEAD - 24) / 2 - INSET, top: 11 },
  top: { flexDirection: 'row', alignItems: 'center' },
  name: { flexShrink: 1 },
  what: { flexDirection: 'row', gap: 8 },
  /** Only takes what the subject leaves free. */
  rest: { flex: 1, minWidth: 0 },
  count: { marginLeft: 7 },
  space: { flexGrow: 1, minWidth: 8 },
  none: { display: 'none' },
  time: { marginLeft: 7, fontVariant: ['tabular-nums'] },
})
