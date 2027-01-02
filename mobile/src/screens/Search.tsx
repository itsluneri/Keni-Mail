import { useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native'
import { readQuery } from '../data/query.ts'
import {
  fails,
  get,
  keepSearch,
  refresh,
  search,
  source,
  tune,
  type,
  useApp,
} from '../data/store.ts'
import type { Address } from '../data/types.ts'
import { BOXES, ROUND, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button, IconButton } from '../ui/Button.tsx'
import { Chips } from '../ui/Chips.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Input } from '../ui/Input.tsx'
import { Item } from '../ui/Item.tsx'
import { Press } from '../ui/Press.tsx'
import { Text, typeOf } from '../ui/Text.tsx'
import type { InputRef } from '../ui/refs.ts'
import { END, MailList } from './MailList.tsx'

const FILTERS: { value: string; text: string; icon: IconName }[] = [
  { value: 'is:unread', text: 'Unread', icon: 'mail' },
  { value: 'has:attachment', text: 'With files', icon: 'attach' },
  { value: 'is:starred', text: 'Starred', icon: 'star' },
  { value: 'after:7d', text: 'Last 7 days', icon: 'date' },
]

/** Turns one of the filters on or off. What was found counts then, not the keyboard. */
function turn(key: string) {
  Keyboard.dismiss()
  const { typed, filters } = get()
  search(typed, filters.includes(key) ? filters.filter((one) => one !== key) : [...filters, key])
}

export function Search() {
  // Typing doesn’t touch any of this, only what comes of it does.
  const query = useApp((s) => s.query)
  const on = useApp((s) => s.filters)
  return (
    <View style={styles.fill}>
      <Field />
      <View style={styles.filters}>
        <Chips options={FILTERS} on={on} onTurn={turn} />
      </View>
      {query ? <Found query={query} /> : <Start />}
    </View>
  )
}

/** Before anything was asked: what was asked before, and the people one writes with. */
function Start() {
  const recent = useApp((s) => s.settings.recent)
  const changed = useApp((s) => s.accounts)
  const [people, setPeople] = useState<Address[]>([])
  useEffect(() => {
    let stale = false
    void source.people('').then((found) => !stale && setPeople(found))
    return () => {
      stale = true
    }
  }, [changed])
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: END }}
    >
      {recent.length > 0 && (
        <>
          <View style={styles.head}>
            <Text kind="head" style={styles.fill} accessibilityRole="header">
              Searched before
            </Text>
            <Press onPress={() => tune({ recent: [] })} radius={12} slop={8} label="Clear">
              <View style={styles.clear}>
                <Text kind="label" color="dim">
                  Clear
                </Text>
              </View>
            </Press>
          </View>
          {recent.map((one) => (
            <Item key={one} icon="clock" title={one} onPress={() => search(one)} />
          ))}
        </>
      )}
      {people.length > 0 && (
        <>
          <View style={styles.head}>
            <Text kind="head" accessibilityRole="header">
              People
            </Text>
          </View>
          {people.map((one) => (
            <Item
              key={one.address}
              icon="person"
              title={one.name || one.address}
              text={one.name ? one.address : ''}
              onPress={() => search(`from:${one.address}`)}
            />
          ))}
        </>
      )}
    </ScrollView>
  )
}

const NOTHING = { title: 'Nothing found', text: 'Try fewer or shorter words.' }

function Found({ query }: { query: string }) {
  const found = useApp((s) => s.found)
  const words = useMemo(() => readQuery(query).words, [query])
  return (
    <MailList
      rows={found}
      turn={query}
      tab="search"
      words={words}
      nothing={NOTHING}
      footer={<Further key={query} query={query} />}
    />
  )
}

/** Not all mail is on the phone. What is older can be looked for at the provider. */
function Further({ query }: { query: string }) {
  const [now, setNow] = useState<'' | 'busy' | 'done'>('')
  const scope = useApp((s) => s.scope)
  const go = () => {
    setNow('busy')
    source.further(scope, query).then(
      async () => {
        await refresh()
        setNow('done')
      },
      (error) => {
        setNow('')
        fails(error)
      },
    )
  }
  return (
    <View style={styles.further}>
      {now === 'done' ? (
        <Text color="dim">That’s everything</Text>
      ) : (
        <Button
          look="quiet"
          text={now ? 'Looking' : 'Look for older mail too'}
          disabled={!!now}
          onPress={go}
        />
      )}
    </View>
  )
}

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
    const timer = setTimeout(() => field.current?.focus(), 480)
    return () => clearTimeout(timer)
  }, [here])
  return (
    <View style={styles.top}>
      <View style={[styles.field, { backgroundColor: theme.inner }]}>
        <Icon name="search" size={19} color={theme.dim} />
        <Input
          ref={field}
          value={typed}
          onChangeText={type}
          onSubmitEditing={keepSearch}
          placeholder="Search"
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Search"
          style={[styles.input, typeOf('strong')]}
        />
        {some && (
          <IconButton
            icon="close"
            label="Clear"
            color="dim"
            size={19}
            onPress={() => {
              search('', [])
              field.current?.focus()
            }}
          />
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { minHeight: BOXES + 2, paddingHorizontal: 10, paddingTop: 10 },
  field: {
    height: ROUND + 2,
    borderRadius: 23,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    overflow: 'hidden',
  },
  input: { flex: 1, height: ROUND + 2, paddingHorizontal: 10, paddingVertical: 0, outlineWidth: 0 },
  further: { alignItems: 'center', paddingVertical: 20 },
  filters: { paddingTop: 8, paddingBottom: 8 },
  head: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingLeft: SIDE,
    paddingRight: 8,
    paddingTop: 14,
    paddingBottom: 4,
  },
  clear: { height: 26, justifyContent: 'center', paddingHorizontal: 9 },
})
