import { useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated'
import { readQuery } from '../data/query.ts'
import { get, keepSearch, search, set, source, tune, type, useApp } from '../data/store.ts'
import { Top, useTop } from '../shell/Top.tsx'
import { fade } from '../theme/motion.ts'
import { APART, BIG, ROUND, SEAM, SIDE, SMALL, TEXT } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Round } from '../ui/Button.tsx'
import { Chips } from '../ui/Chips.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Input } from '../ui/Input.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Press } from '../ui/Press.tsx'
import { Text, typeOf } from '../ui/Text.tsx'
import type { InputRef } from '../ui/refs.ts'
import { useSpring } from '../ui/useSpring.ts'
import { MailList, useEnd } from './MailList.tsx'

const FILTERS: { value: string; text: string; short: string; icon: IconName }[] = [
  { value: 'is:unread', text: 'Unread', short: 'Unread', icon: 'mail' },
  { value: 'has:attachment', text: 'With files', short: 'Files', icon: 'attach' },
  { value: 'is:starred', text: 'Starred', short: 'Starred', icon: 'star' },
  { value: 'after:7d', text: 'Last 7 days', short: '7 days', icon: 'week' },
]

/** How many mails each of them would find. */
function useAmounts(needed: boolean) {
  const scope = useApp((s) => s.scope)
  const changed = useApp((s) => s.version)
  const [amounts, setAmounts] = useState<number[]>([])
  useEffect(() => {
    if (!needed) return
    let stale = false
    void Promise.all(FILTERS.map((one) => source.search(scope, one.value))).then((all) => {
      if (!stale) setAmounts(all.map((found) => found.length))
    })
    return () => {
      stale = true
    }
  }, [needed, scope, changed])
  return amounts
}

/** The quickest ways to find something, before anything was typed. */
function Tiles({ onPick }: { onPick: (value: string) => void }) {
  const theme = useTheme()
  const amounts = useAmounts(true)
  return (
    <View style={styles.tiles}>
      {FILTERS.map(({ value, text, icon }, n) => (
        <Press
          key={value}
          label={`${text}, ${amounts[n] ?? 0}`}
          radius={[
            n === 0 ? BIG : SMALL,
            n === 1 ? BIG : SMALL,
            n === 3 ? BIG : SMALL,
            n === 2 ? BIG : SMALL,
          ]}
          held={BIG}
          sink={0.97}
          color={theme.card}
          style={styles.tile}
          onPress={() => onPick(value)}
        >
          <View style={styles.inside}>
            <View style={styles.over}>
              <Icon name={icon} size={22} color={theme.text} />
              <Text kind="strong" color="faint">
                {amounts[n] ?? ''}
              </Text>
            </View>
            <Text kind="strong" weight={500} numberOfLines={1}>
              {text}
            </Text>
          </View>
        </Press>
      ))}
    </View>
  )
}

/** Turns one of the filters on or off. What was found counts then, not the keyboard. */
function turn(key: string) {
  Keyboard.dismiss()
  const { typed, filters } = get()
  search(typed, filters.includes(key) ? filters.filter((one) => one !== key) : [...filters, key])
}

export function Search() {
  const theme = useTheme()
  const top = useTop()
  const y = useSharedValue(0)
  // Typing doesn’t touch any of this, only what comes of it does.
  const query = useApp((s) => s.query)
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      {query ? <Found query={query} top={top} y={y} /> : <Start top={top} />}
      <Top
        left={
          <Round icon="menu" label="Mailboxes and accounts" onPress={() => set({ menu: true })} />
        }
        middle={<Field />}
      />
    </View>
  )
}

/** Before anything was asked. */
function Start({ top }: { top: number }) {
  const end = useEnd()
  const recent = useApp((s) => s.settings.recent)
  const come = useSpring(1, fade.slow, 0)
  const coming = useAnimatedStyle(() => ({ opacity: come.get() }))
  return (
    <Animated.ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      style={coming}
      contentContainerStyle={{ paddingTop: top, paddingBottom: end }}
    >
      <Tiles onPick={turn} />
      {recent.length > 0 && (
        <View style={styles.recent}>
          <View style={styles.head}>
            <Text kind="small" color="dim" style={styles.fill}>
              Recent
            </Text>
            <Press onPress={() => tune({ recent: [] })} radius={16} slop={8}>
              <View style={styles.clear}>
                <Text kind="small">Clear</Text>
              </View>
            </Press>
          </View>
          <Group>
            {recent.map((one) => (
              <Item key={one} icon="clock" title={one} onPress={() => search(one)} />
            ))}
          </Group>
        </View>
      )}
    </Animated.ScrollView>
  )
}

const NOTHING = { title: 'No results', text: 'Try fewer or shorter words.' }

function Found({ query, top, y }: { query: string; top: number; y: SharedValue<number> }) {
  const found = useApp((s) => s.found)
  const words = useMemo(() => readQuery(query).words, [query])
  return (
    <MailList
      rows={found}
      page="search"
      turn={query}
      tab="search"
      y={y}
      top={top}
      words={words}
      header={HEADER}
      nothing={NOTHING}
    />
  )
}

function Filters() {
  const on = useApp((s) => s.filters)
  return (
    <View style={styles.filters}>
      <Chips options={FILTERS} on={on} onTurn={turn} />
    </View>
  )
}
const HEADER = <Filters />

function Field() {
  const theme = useTheme()
  const here = useApp((s) => s.tab === 'search')
  const typed = useApp((s) => s.typed)
  const some = useApp((s) => !!s.typed || s.filters.length > 0)
  const field = useRef<InputRef>(null)
  // After the page has come in, so the keyboard doesn’t push into its movement.
  useEffect(() => {
    if (!here) return field.current?.blur()
    const { typed, filters } = get()
    // Someone who comes back to what they found wants to see that.
    if (typed || filters.length) return
    const timer = setTimeout(() => field.current?.focus(), 260)
    return () => clearTimeout(timer)
  }, [here])
  return (
    <View style={[styles.field, { backgroundColor: theme.raised }]}>
      <Input
        ref={field}
        value={typed}
        onChangeText={type}
        onSubmitEditing={keepSearch}
        placeholder="Search mail"
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Search mail"
        style={[styles.input, typeOf('strong', 400)]}
      />
      {some && (
        <Round
          icon="close"
          label="Clear"
          onPress={() => {
            search('', [])
            field.current?.focus()
          }}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  filters: { paddingBottom: 16 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: SEAM, paddingHorizontal: SIDE },
  tile: { flexBasis: '40%', flexGrow: 1 },
  inside: { height: 92, padding: 15, justifyContent: 'space-between' },
  over: { flexDirection: 'row', justifyContent: 'space-between' },
  recent: { paddingHorizontal: SIDE, paddingTop: APART },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: TEXT - SIDE,
    paddingRight: 4,
    paddingBottom: 4,
  },
  clear: { height: 32, justifyContent: 'center', paddingHorizontal: 12 },
  field: {
    flex: 1,
    height: ROUND,
    borderRadius: ROUND / 2,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  input: { flex: 1, height: ROUND, paddingHorizontal: 18, paddingVertical: 0, outlineWidth: 0 },
})
