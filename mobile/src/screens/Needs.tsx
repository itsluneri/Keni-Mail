import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { ago, short } from '../data/format.ts'
import { act, openRow, snooze, useApp } from '../data/store.ts'
import type { Shelves, ThreadRow } from '../data/types.ts'
import { Edge } from '../shell/Fade.tsx'
import { tops, useFolding } from '../shell/Nav.tsx'
import { BOXES, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Arrow } from '../ui/Arrow.tsx'
import { IconButton } from '../ui/Button.tsx'
import { Fold } from '../ui/Fold.tsx'
import type { IconName } from '../ui/Icon.tsx'
import { Item } from '../ui/Item.tsx'
import { Ring } from '../ui/Mark.tsx'
import { Press } from '../ui/Press.tsx'
import { Sketch } from '../ui/Sketch.tsx'
import { Text } from '../ui/Text.tsx'
import { yes } from '../ui/buzz.ts'
import { usePresence } from '../ui/presence.ts'
import type { ScrollRef } from '../ui/refs.ts'
import { Empty, END } from './MailList.tsx'

const keyed = (rows: ThreadRow[]) => rows.map((row, n) => ({ key: row.id, row, first: n === 0 }))
const NONE: ThreadRow[] = []

/** Questions nobody has answered yet: yours to answer, or theirs. */
export function Needs() {
  const theme = useTheme()
  const onScroll = useFolding()
  const shelves = useApp((s) => s.shelves)
  const scope = useApp((s) => s.scope)
  const page = useRef<ScrollRef>(null)
  const needs = shelves?.needs ?? NONE
  const items = useMemo(() => keyed(needs), [needs])
  const [shown, drop] = usePresence(items, `${scope} ${!shelves}`)

  useEffect(() => {
    tops.set('needs', () => page.current?.scrollTo({ y: 0, animated: true }))
  }, [])

  return (
    <View style={styles.fill}>
      <View style={styles.head}>
        <Text kind="title" accessibilityRole="header">
          Needs you
        </Text>
        {needs.length > 0 && (
          <Text kind="title" weight={500} color="faint">
            {needs.length}
          </Text>
        )}
      </View>
      <View style={styles.fill}>
        <Animated.ScrollView
          ref={page}
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: END, flexGrow: 1 }}
        >
          {!shelves && <Sketch />}
          {shown.map(({ key, item, gone, fresh }) => (
            <Fold key={key} open={!gone} still={!fresh} onGone={() => drop(key)}>
              <Need row={item.row} first={item.first} />
            </Fold>
          ))}
          {shelves && !needs.length && !shown.length && (
            <View style={styles.none}>
              <Empty title="Nothing needs you" text="Questions and unanswered mail show up here." />
            </View>
          )}
          {shelves && <Shelf shelves={shelves} />}
        </Animated.ScrollView>
        <Edge color={theme.sheet} style={styles.edge} />
      </View>
    </View>
  )
}

/** A tap opens the mail, the circle ticks it off. */
function Need({ row, first }: { row: ThreadRow; first: boolean }) {
  const theme = useTheme()
  const [done, setDone] = useState(false)
  const { task } = row
  const old = task ? ago(task.since) : ''
  // Undo brings it back while it may still be here.
  useEffect(() => setDone(false), [row])
  return (
    <View>
      {!first && <View style={[styles.line, { backgroundColor: theme.line }]} />}
      <View style={styles.need}>
        <Press
          role="checkbox"
          label="Done"
          state={{ checked: done }}
          radius={22}
          style={styles.tick}
          onPress={() => {
            yes()
            setDone(true)
            // Long enough to see that it was ticked off.
            setTimeout(() => void act([row.id], 'done'), 320)
          }}
        >
          <View style={styles.middle}>
            <Ring on={done} />
          </View>
        </Press>
        <Press
          radius={14}
          onPress={() => openRow(row)}
          label={`${row.sender}, ${task?.asks || row.subject}`}
          style={styles.fill}
        >
          <View style={styles.says}>
            <Text kind="strong" numberOfLines={2}>
              {task?.asks || row.subject}
            </Text>
            <Text kind="small" color="dim" numberOfLines={1}>
              {`${row.sender}, ${task?.kind === 'follow' ? `no answer for ${old}` : `${old} ago`}`}
            </Text>
          </View>
        </Press>
      </View>
    </View>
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
    back: 'undo',
    label: 'Bring it back',
    when: (row) => `until ${short(row.snoozed)}`,
    run: (row) => void snooze([row.id], 0),
  },
  done: {
    title: 'Done',
    icon: 'done',
    back: 'undo',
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
        <Drawer key={kind} kind={kind} rows={shelves[kind]} first={n === 0} />
      ))}
    </View>
  )
}

function Drawer({ kind, rows, first }: { kind: Kind; rows: ThreadRow[]; first: boolean }) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const { title, icon, back, label, when, run } = KINDS[kind]
  const items = useMemo(() => keyed(rows), [rows])
  const [shown, drop] = usePresence(items, kind)
  return (
    <View>
      {!first && <View style={[styles.line, { backgroundColor: theme.line, marginLeft: SIDE }]} />}
      <Item
        icon={icon}
        title={title}
        end={
          <View style={styles.end}>
            <Text color="dim">{rows.length}</Text>
            <Arrow open={open} />
          </View>
        }
        onPress={() => setOpen(!open)}
      />
      <Fold open={open}>
        {shown.map(({ key, item: { row }, gone, fresh }) => (
          <Fold key={key} open={!gone} still={!fresh} onGone={() => drop(key)}>
            <View style={styles.put}>
              <Press
                radius={14}
                onPress={() => openRow(row)}
                label={`${row.sender}, ${row.subject}`}
                style={styles.fill}
              >
                <View style={styles.other}>
                  <Text numberOfLines={1}>{row.subject}</Text>
                  <Text kind="small" color="dim" numberOfLines={1}>
                    {[row.sender, when(row)].filter(Boolean).join(', ')}
                  </Text>
                </View>
              </Press>
              <IconButton
                icon={back}
                label={label}
                color="dim"
                size={19}
                onPress={() => run(row)}
              />
            </View>
          </Fold>
        ))}
      </Fold>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  head: {
    height: BOXES,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SIDE,
  },
  edge: { position: 'absolute', left: 0, right: 0, top: 0, height: 10 },
  none: { height: 300 },
  line: { height: 1, marginLeft: 54, marginRight: SIDE },
  need: { flexDirection: 'row', paddingLeft: 5, paddingRight: 6 },
  tick: { width: 44, height: 48, marginTop: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  says: { paddingLeft: 5, paddingRight: 10, paddingVertical: 13, gap: 2 },
  shelf: { paddingTop: 28 },
  end: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  put: { flexDirection: 'row', alignItems: 'center', paddingLeft: 40, paddingRight: 6 },
  other: { paddingHorizontal: 10, paddingVertical: 8 },
})
