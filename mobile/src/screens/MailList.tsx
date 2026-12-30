import { useCallback, useEffect, useMemo, useRef, type ReactElement } from 'react'
import { RefreshControl, StyleSheet, View, type FlatList } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated'
import { era } from '../data/format.ts'
import type { Tab } from '../data/store.ts'
import type { ThreadRow } from '../data/types.ts'
import { tops, useNav } from '../shell/Nav.tsx'
import { useScroll } from '../shell/stage.ts'
import { fade } from '../theme/motion.ts'
import { TEXT } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Loader } from '../ui/Loader.tsx'
import { Rise } from '../ui/Rise.tsx'
import { Text } from '../ui/Text.tsx'
import { usePresence, type Shown } from '../ui/presence.ts'
import { MailRow } from './MailRow.tsx'

type Entry =
  | { key: string; kind: 'head'; text: string }
  | { key: string; kind: 'mail'; row: ThreadRow; first: boolean; last: boolean }

const headOf = (row: ThreadRow, plain: boolean) => (plain ? '' : era(row.date))

/** Puts the days between the mails, and finds the ends of every group. */
function entries(rows: ThreadRow[], plain: boolean): Entry[] {
  const out: Entry[] = []
  rows.forEach((row, n) => {
    const head = headOf(row, plain)
    const first = n === 0 || headOf(rows[n - 1]!, plain) !== head
    const last = n === rows.length - 1 || headOf(rows[n + 1]!, plain) !== head
    // Today needs no name, it is what someone sees first.
    if (first && head && head !== 'Today')
      out.push({ key: `head ${head}`, kind: 'head', text: head })
    out.push({ key: row.id, kind: 'mail', row, first, last })
  })
  return out
}

export type Nothing = { title: string; text: string }

/** What a list keeps free at its end. */
export const useEnd = () => useNav() + 28

export function MailList({
  rows,
  page,
  turn = '',
  tab,
  y,
  top,
  plain = false,
  words,
  header,
  nothing,
  refreshing,
  onRefresh,
}: {
  /** null while they are still on the way. */
  rows: ThreadRow[] | null
  /** Another page comes in as a whole instead of row by row. */
  page: string
  /** When this changes the mails are swapped at once, without any of them moving. */
  turn?: string
  tab: Tab
  y: SharedValue<number>
  /** Where the list starts, below the round buttons. */
  top: number
  /** Without days between the mails. */
  plain?: boolean
  words?: string[]
  header?: ReactElement
  nothing: Nothing
  refreshing?: boolean
  onRefresh?: () => void
}) {
  const theme = useTheme()
  const end = useEnd()
  const list = useRef<FlatList<Shown<Entry>>>(null)
  const items = useMemo(() => entries(rows ?? [], plain), [rows, plain])
  const [shown, drop] = usePresence(items, `${page} ${turn} ${rows ? '' : 'loading'}`)
  const onScroll = useScroll(y)

  useEffect(() => {
    tops.set(tab, () => list.current?.scrollToOffset({ offset: 0, animated: true }))
  }, [tab])
  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false })
  }, [page, turn])

  // Only until the first mails have come in.
  const early = useRef(!turn)
  const arrived = !!rows
  useEffect(() => {
    if (!arrived) return
    const timer = setTimeout(() => (early.current = false), 700)
    return () => clearTimeout(timer)
  }, [arrived])

  const come = useSharedValue(0)
  useEffect(() => {
    come.set(0)
    come.set(withSpring(1, fade.slow))
  }, [page, !rows, come])
  const coming = useAnimatedStyle(() => ({
    opacity: come.get(),
    transform: [{ translateY: 16 * (1 - come.get()) }],
  }))

  const draw = useCallback(
    ({ item: { key, item, gone, fresh }, index }: { item: Shown<Entry>; index: number }) => (
      <Rise turn={early.current && index < 12 ? index : -1}>
        <Fold
          open={!gone}
          still={!fresh}
          side={item.kind === 'mail' ? 56 : 0}
          onGone={() => drop(key)}
        >
          {item.kind === 'head' ? (
            <Text kind="small" color="dim" style={styles.head} accessibilityRole="header">
              {item.text}
            </Text>
          ) : (
            <MailRow
              row={item.row}
              first={item.first}
              last={item.last}
              gone={gone}
              {...(words ? { words } : {})}
            />
          )}
        </Fold>
      </Rise>
    ),
    [drop, words],
  )

  return (
    <Animated.View style={[styles.fill, coming]}>
      <Animated.FlatList
        ref={list}
        data={shown}
        renderItem={draw}
        keyExtractor={(one) => one.key}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        // Behind a keyboard there is room for less.
        initialNumToRender={turn ? 7 : 11}
        maxToRenderPerBatch={turn ? 4 : 6}
        windowSize={turn ? 3 : 5}
        contentContainerStyle={{ paddingTop: top, paddingBottom: end, flexGrow: 1 }}
        {...(header ? { ListHeaderComponent: header } : {})}
        ListEmptyComponent={
          <View style={styles.middle}>{rows ? <Empty {...nothing} /> : <Loader />}</View>
        }
        {...(onRefresh
          ? {
              refreshControl: (
                <RefreshControl
                  refreshing={!!refreshing}
                  onRefresh={onRefresh}
                  progressViewOffset={top}
                  colors={[theme.onPrimary]}
                  tintColor={theme.text}
                  progressBackgroundColor={theme.primary}
                />
              ),
            }
          : {})}
      />
    </Animated.View>
  )
}

export function Empty({ title, text }: Nothing) {
  return (
    <View style={styles.empty}>
      <Text kind="strong" weight={500} style={styles.center}>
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
  fill: { flex: 1 },
  head: { paddingHorizontal: TEXT, paddingTop: 22, paddingBottom: 8 },
  middle: { flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingHorizontal: 48, gap: 4 },
  center: { textAlign: 'center' },
})
