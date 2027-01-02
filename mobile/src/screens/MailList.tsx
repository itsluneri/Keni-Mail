import { memo, useCallback, useEffect, useMemo, useRef, type ReactElement } from 'react'
import { RefreshControl, StyleSheet, View, type FlatList } from 'react-native'
import Animated from 'react-native-reanimated'
import type { Nothing } from '../data/boxes.ts'
import { era } from '../data/format.ts'
import { useApp, type Tab } from '../data/store.ts'
import type { ThreadRow } from '../data/types.ts'
import { tops, useFolding } from '../shell/Nav.tsx'
import { FAB, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Sketch } from '../ui/Sketch.tsx'
import { Text } from '../ui/Text.tsx'
import { usePresence, type Shown } from '../ui/presence.ts'
import { MailRow } from './MailRow.tsx'

type Entry =
  | { key: string; kind: 'head'; text: string; first: boolean }
  | { key: string; kind: 'mail'; row: ThreadRow; first: boolean }

/** Puts the days between the mails, and finds the first one of every group. */
function entries(rows: ThreadRow[], plain: boolean): Entry[] {
  const out: Entry[] = []
  let before = ''
  rows.forEach((row, n) => {
    const head = plain ? '' : era(row.date)
    const first = n === 0 || head !== before
    if (first && head) out.push({ key: `head ${head}`, kind: 'head', text: head, first: n === 0 })
    out.push({ key: row.id, kind: 'mail', row, first })
    before = head
  })
  return out
}

/** What a list keeps free at its end, so its last mail can stand above the button to write. */
export const END = FAB + SIDE * 2 + 8

/** One line of the list. It is only drawn again when something in it is different. */
const Line = memo(function Line({
  one: { key, item, gone, fresh },
  drop,
  words,
}: {
  one: Shown<Entry>
  drop: (key: string) => void
  words: string[] | undefined
}) {
  return (
    <Fold open={!gone} still={!fresh} onGone={() => drop(key)}>
      {item.kind === 'head' ? (
        <Text
          kind="head"
          numberOfLines={1}
          style={[styles.head, !item.first && styles.later]}
          accessibilityRole="header"
        >
          {item.text}
        </Text>
      ) : (
        <MailRow row={item.row} first={item.first} gone={gone} {...(words ? { words } : {})} />
      )}
    </Fold>
  )
})

/** Lines that are the same as last time stay the same thing. */
function useEntries(rows: ThreadRow[] | null, plain: boolean) {
  const last = useRef(new Map<string, Entry>())
  return useMemo(() => {
    const now = entries(rows ?? [], plain).map((one) => {
      const old = last.current.get(one.key)
      if (!old || old.first !== one.first || old.kind !== one.kind) return one
      const same = old.kind === 'mail' ? one.kind === 'mail' && old.row === one.row : true
      return same ? old : one
    })
    last.current = new Map(now.map((one) => [one.key, one]))
    return now
  }, [rows, plain])
}

export const MailList = memo(function MailList({
  rows,
  turn = '',
  tab,
  plain = false,
  words,
  header,
  nothing,
  refreshing,
  onRefresh,
  onEnd,
  footer,
}: {
  /** null while they are still on the way. */
  rows: ThreadRow[] | null
  /** When this changes the mails are swapped at once, without any of them moving. */
  turn?: string
  tab: Tab
  /** Without days between the mails. */
  plain?: boolean
  words?: string[]
  header?: ReactElement
  nothing: Nothing
  refreshing?: boolean
  onRefresh?: () => void
  /** Somebody gets close to the last one. */
  onEnd?: () => void
  footer?: ReactElement
}) {
  const theme = useTheme()
  const onScroll = useFolding()
  const headings = useApp((s) => s.settings.headings)
  const list = useRef<FlatList<Shown<Entry>>>(null)
  const items = useEntries(rows, plain || !headings)
  const [shown, drop] = usePresence(items, `${turn} ${rows ? '' : 'loading'}`)

  useEffect(() => {
    tops.set(tab, () => list.current?.scrollToOffset({ offset: 0, animated: true }))
  }, [tab])
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false })
  }, [turn])

  const draw = useCallback(
    ({ item }: { item: Shown<Entry> }) => <Line one={item} drop={drop} words={words} />,
    [drop, words],
  )

  return (
    <Animated.FlatList
      ref={list}
      data={shown}
      renderItem={draw}
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyExtractor={(one) => one.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      // Behind a keyboard there is room for less.
      initialNumToRender={turn ? 8 : 12}
      maxToRenderPerBatch={turn ? 4 : 6}
      windowSize={turn ? 3 : 5}
      contentContainerStyle={{ paddingTop: 4, paddingBottom: END, flexGrow: 1 }}
      {...(header ? { ListHeaderComponent: header } : {})}
      {...(footer ? { ListFooterComponent: footer } : {})}
      {...(onEnd ? { onEndReached: onEnd, onEndReachedThreshold: 1.5 } : {})}
      ListEmptyComponent={rows ? <Empty {...nothing} /> : <Sketch />}
      {...(onRefresh
        ? {
            refreshControl: (
              <RefreshControl
                refreshing={!!refreshing}
                onRefresh={onRefresh}
                colors={[theme.accent]}
                tintColor={theme.dim}
                progressBackgroundColor={theme.float}
              />
            ),
          }
        : {})}
    />
  )
})

export function Empty({ title, text }: Nothing) {
  return (
    <View style={styles.empty}>
      <Text kind="head" style={styles.center}>
        {title}
      </Text>
      {!!text && (
        <Text color="dim" style={styles.center}>
          {text}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: SIDE, paddingTop: 10, paddingBottom: 6 },
  later: { paddingTop: 30 },
  empty: {
    flex: 1,
    minHeight: 320,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 48,
    gap: 4,
  },
  center: { textAlign: 'center' },
})
