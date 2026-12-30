import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { ago, short } from '../data/format.ts'
import { act, openRow, set, snooze, useApp } from '../data/store.ts'
import type { Shelves, ThreadRow } from '../data/types.ts'
import { tops } from '../shell/Nav.tsx'
import { Big, Top, useTop } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { APART, BIG, INSET, SEAM, SIDE, SMALL } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { IconButton, Round } from '../ui/Button.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Loader } from '../ui/Loader.tsx'
import { Press } from '../ui/Press.tsx'
import { Ring } from '../ui/Ring.tsx'
import { Text } from '../ui/Text.tsx'
import { yes } from '../ui/buzz.ts'
import { soft } from '../ui/ease.ts'
import { usePresence } from '../ui/presence.ts'
import type { ScrollRef } from '../ui/refs.ts'
import { useSpring } from '../ui/useSpring.ts'
import { Empty, useEnd } from './MailList.tsx'

const SHAPE = soft(
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
)

type Keyed = { key: string; row: ThreadRow; first: boolean; last: boolean }
const keyed = (rows: ThreadRow[]): Keyed[] =>
  rows.map((row, n) => ({ key: row.id, row, first: n === 0, last: n === rows.length - 1 }))
const NONE: ThreadRow[] = []

export function Needs() {
  const theme = useTheme()
  const top = useTop()
  const end = useEnd()
  const shelves = useApp((s) => s.shelves)
  const scope = useApp((s) => s.scope)
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  const page = useRef<ScrollRef>(null)
  const needs = shelves?.needs ?? NONE
  const items = useMemo(() => keyed(needs), [needs])
  const [shown, drop] = usePresence(items, `${scope} ${!shelves}`)

  useEffect(() => {
    tops.set('needs', () => page.current?.scrollTo({ y: 0, animated: true }))
  }, [])

  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Animated.ScrollView
        ref={page}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: top, paddingBottom: end, flexGrow: 1 }}
      >
        <Big title="Needs you" number={needs.length} />
        {!shelves && (
          <View style={styles.middle}>
            <Loader />
          </View>
        )}
        {shown.map(({ key, item, gone, fresh }) => (
          <Fold key={key} open={!gone} still={!fresh} side={56} onGone={() => drop(key)}>
            <Need row={item.row} first={item.first} last={item.last} />
          </Fold>
        ))}
        {shelves && !needs.length && (
          <Fold open still={!shown.length}>
            <View style={styles.none}>
              <Empty title="Nothing needs you" text="Questions and unanswered mail show up here." />
            </View>
          </Fold>
        )}
        {shelves && <Shelf shelves={shelves} />}
      </Animated.ScrollView>
      <Top
        title="Needs you"
        y={y}
        left={
          <Round icon="menu" label="Mailboxes and accounts" onPress={() => set({ menu: true })} />
        }
      />
    </View>
  )
}

function NeedFace({ row }: { row: ThreadRow }) {
  const { task } = row
  const old = task ? ago(task.since) : ''
  return (
    <View style={styles.face}>
      <Text kind="strong" numberOfLines={2}>
        {task?.asks || row.subject}
      </Text>
      <Text color="dim" numberOfLines={1}>
        {`${row.sender}, ${task?.kind === 'follow' ? `no answer for ${old}` : `${old} ago`}`}
      </Text>
    </View>
  )
}

/** A tap opens the mail, the check ticks it off. */
function Need({ row, first, last }: { row: ThreadRow; first: boolean; last: boolean }) {
  const theme = useTheme()
  const [done, setDone] = useState(false)
  const over = first ? BIG : SMALL
  const under = last ? BIG : SMALL
  const shape = {
    borderTopLeftRadius: over,
    borderTopRightRadius: over,
    borderBottomLeftRadius: under,
    borderBottomRightRadius: under,
  }
  // Undo brings it back while it may still be here.
  useEffect(() => setDone(false), [row])
  return (
    <Animated.View
      collapsable={false}
      style={[styles.need, { backgroundColor: theme.card }, shape, SHAPE]}
    >
      <Press
        onPress={() => openRow(row)}
        label={`${row.sender}, ${row.task?.asks || row.subject}`}
        style={styles.fill}
      >
        <NeedFace row={row} />
      </Press>
      <Press
        role="checkbox"
        label="Done"
        state={{ checked: done }}
        radius={26}
        style={styles.tick}
        onPress={() => {
          yes()
          setDone(true)
          // Long enough to see that it was ticked off.
          setTimeout(() => void act([row.id], 'done'), 200)
        }}
      >
        <View style={styles.center}>
          <Ring on={done} />
        </View>
      </Press>
    </Animated.View>
  )
}

type Kind = Exclude<keyof Shelves, 'needs'>
const KINDS: Record<
  Kind,
  {
    title: string
    icon: IconName
    back: IconName
    label: string
    when: (row: ThreadRow) => string
    run: (row: ThreadRow) => void
  }
> = {
  waits: {
    title: 'Waiting for others',
    icon: 'people',
    back: 'close',
    label: 'Stop waiting',
    when: ({ task }) => (task ? `since ${short(task.since)}` : ''),
    run: (row) => void act([row.id], 'done'),
  },
  snoozed: {
    title: 'Snoozed',
    icon: 'clock',
    back: 'reply',
    label: 'Bring it back',
    when: (row) => `until ${short(row.snoozed)}`,
    run: (row) => void snooze([row.id], 0),
  },
  done: {
    title: 'Done',
    icon: 'done',
    back: 'reply',
    label: 'Not done',
    when: () => '',
    run: (row) => void act([row.id], 'undone', true),
  },
}

/** What can wait is folded away below. */
function Shelf({ shelves }: { shelves: Shelves }) {
  const kinds = (['waits', 'snoozed', 'done'] as const).filter((one) => shelves[one].length)
  return (
    <View style={styles.shelf}>
      {kinds.map((kind, n) => (
        <Drawer
          key={kind}
          kind={kind}
          rows={shelves[kind]}
          first={n === 0}
          last={n === kinds.length - 1}
        />
      ))}
    </View>
  )
}

function Drawer({
  kind,
  rows,
  first,
  last,
}: {
  kind: Kind
  rows: ThreadRow[]
  first: boolean
  last: boolean
}) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const { title, icon } = KINDS[kind]
  const items = useMemo(() => keyed(rows), [rows])
  const [shown, drop] = usePresence(items, kind)
  const turn = useSpring(open ? 1 : 0)
  const under = useSpring(last && !open ? BIG : SMALL)
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 90}deg` }] }))
  const head = useAnimatedStyle(() => ({
    borderBottomLeftRadius: under.get(),
    borderBottomRightRadius: under.get(),
  }))
  return (
    <View>
      <Animated.View
        style={[
          styles.drawer,
          {
            backgroundColor: theme.card,
            borderTopLeftRadius: first ? BIG : SMALL,
            borderTopRightRadius: first ? BIG : SMALL,
          },
          head,
        ]}
      >
        <Press
          onPress={() => setOpen(!open)}
          state={{ expanded: open }}
          label={`${title}, ${rows.length}`}
        >
          <View style={styles.head}>
            <Icon name={icon} color={theme.text} />
            <Text kind="strong" weight={400} style={styles.fill}>
              {title}
            </Text>
            <Text color="dim">{rows.length}</Text>
            <Animated.View style={arrow}>
              <Icon name="right" size={18} color={theme.faint} />
            </Animated.View>
          </View>
        </Press>
      </Animated.View>
      <Fold open={open}>
        {shown.map(({ key, item, gone, fresh }, n) => (
          <Fold key={key} open={!gone} still={!fresh} side={56} onGone={() => drop(key)}>
            <Put row={item.row} kind={kind} last={last && n === shown.length - 1} />
          </Fold>
        ))}
      </Fold>
    </View>
  )
}

function PutFace({ row, kind }: { row: ThreadRow; kind: Kind }) {
  const when = KINDS[kind].when(row)
  return (
    <View style={styles.put}>
      <Text numberOfLines={1}>{row.subject}</Text>
      <Text kind="small" color="dim" numberOfLines={1}>
        {[row.sender, when].filter(Boolean).join(', ')}
      </Text>
    </View>
  )
}

function Put({ row, kind, last }: { row: ThreadRow; kind: Kind; last: boolean }) {
  const theme = useTheme()
  const { back, label, run } = KINDS[kind]
  const corner = last ? BIG : SMALL
  return (
    <View
      collapsable={false}
      style={[
        styles.drawer,
        styles.putRow,
        {
          backgroundColor: theme.card,
          borderBottomLeftRadius: corner,
          borderBottomRightRadius: corner,
        },
      ]}
    >
      <Press
        onPress={() => openRow(row)}
        style={styles.fill}
        label={`${row.sender}, ${row.subject}`}
      >
        <PutFace row={row} kind={kind} />
      </Press>
      <IconButton icon={back} label={label} onPress={() => run(row)} />
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  none: { paddingVertical: 64 },
  need: { marginHorizontal: SIDE, marginBottom: SEAM, flexDirection: 'row', overflow: 'hidden' },
  tick: { width: 52, height: 52, alignSelf: 'center', marginRight: 3 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  face: { paddingLeft: INSET, paddingRight: 12, paddingVertical: 14, gap: 3 },
  shelf: { marginHorizontal: SIDE, marginTop: APART - SEAM, gap: SEAM },
  drawer: { overflow: 'hidden' },
  head: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingLeft: INSET - 2,
    paddingRight: 12,
  },
  putRow: { marginTop: SEAM, borderRadius: SMALL, flexDirection: 'row', alignItems: 'center' },
  put: { paddingLeft: INSET + 31, paddingRight: 8, paddingVertical: 11 },
})
