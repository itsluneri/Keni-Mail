import { useEffect, useState } from 'react'
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ANY, BOX_ICONS, boxIcon, extrasOf, wantsSomething, type Wanted } from '../data/custom.ts'
import { short } from '../data/format.ts'
import {
  closeSub,
  dropCustom,
  get,
  nameTaken,
  saveCustom,
  set,
  source,
  type Option,
} from '../data/store.ts'
import type { Sorted, ThreadRow } from '../data/types.ts'
import { Big, Top } from '../shell/Top.tsx'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Arrow } from '../ui/Arrow.tsx'
import { Button, IconButton } from '../ui/Button.tsx'
import { Chips } from '../ui/Chips.tsx'
import { Field } from '../ui/Field.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Press } from '../ui/Press.tsx'
import { Text } from '../ui/Text.tsx'
import { tick, yes } from '../ui/buzz.ts'

const KINDS = [
  { value: 'important', text: 'Important', icon: 'important' },
  { value: 'news', text: 'News', icon: 'news' },
  { value: 'notifications', text: 'Notifications', icon: 'bell' },
  { value: 'other', text: 'Other', icon: 'other' },
] as const
const ONLY = [
  { value: 'unread', text: 'Unread', icon: 'mail' },
  { value: 'starred', text: 'Starred', icon: 'star' },
  { value: 'files', text: 'With files', icon: 'attach' },
] as const
const WHERE: Option[] = [
  { value: 'inbox', text: 'Only the inbox' },
  { value: 'all', text: 'Archive and folders too' },
]
const DAYS: Option[] = [
  { value: '7', text: 'The last 7 days' },
  { value: '30', text: 'The last 30 days' },
  { value: '365', text: 'The last year' },
  { value: '0', text: 'Any time' },
]
const FITS: Option[] = [
  { value: 'all', text: 'All of it has to fit' },
  { value: 'any', text: 'One thing is enough' },
]

/** Makes a mailbox with mail of one’s own choice, or changes one. Nothing is moved for it. */
export function BoxPage({ id }: { id: number }) {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const { height } = useReanimatedKeyboardAnimation()
  const above = useAnimatedStyle(() => ({ paddingBottom: Math.max(bottom, -height.get()) + 12 }))
  const [old] = useState(() => get().settings.customs.find((one) => one.id === id))
  const [name, setName] = useState(old?.name ?? '')
  const [icon, setIcon] = useState(old ? boxIcon(old.icon) : 'users')
  const [want, setWant] = useState<Wanted>({ ...ANY, ...old?.want })
  const [icons, setIcons] = useState(false)
  const [more, setMore] = useState(!!old && extrasOf(old.want) > 0)
  const change = (patch: Partial<Wanted>) => setWant((now) => ({ ...now, ...patch }))
  const called = name.trim()
  const taken = !!called && nameTaken(called, id)
  const used = extrasOf(want)

  const save = () => {
    Keyboard.dismiss()
    yes()
    saveCustom({ id, name: called, icon, want })
  }
  const choose =
    (title: string, options: Option[], value: string, pick: (value: string) => void) => () => {
      Keyboard.dismiss()
      set({ sheet: { kind: 'choose', title, options, value, pick } })
    }
  const kinds = (value: string) => {
    const one = value as Sorted
    change({
      kinds: want.kinds.includes(one)
        ? want.kinds.filter((each) => each !== one)
        : [...want.kinds, one],
    })
  }
  const only = (value: string) => {
    const one = value as 'unread' | 'starred' | 'files'
    change({ [one]: !want[one] })
  }

  const [labels, setLabels] = useState<{ id: number; name: string }[]>([])
  useEffect(() => {
    void source.labels().then(setLabels, () => {})
  }, [])
  const label = labels.find((one) => one.id === want.label)

  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Top ground="page" left={<IconButton icon="back" label="Back" onPress={closeSub} />} />
      <Animated.View style={[styles.fill, above]}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.page}
        >
          <Big
            title={old ? `Edit ${old.name}` : 'New mailbox'}
            text="Say what you want to see in it. Your mail stays where it is."
          />
          <View style={styles.groups}>
            <View style={styles.part}>
              <Group color="sheet">
                <Field
                  label="Name"
                  value={name}
                  placeholder="Like Clients"
                  autoCapitalize="sentences"
                  maxLength={40}
                  onChangeText={setName}
                />
                <Item
                  icon={icon}
                  title="Icon"
                  end={<Arrow open={icons} />}
                  onPress={() => {
                    Keyboard.dismiss()
                    setIcons(!icons)
                  }}
                />
              </Group>
              <Fold open={icons}>
                <View style={[styles.icons, { backgroundColor: theme.sheet }]}>
                  {BOX_ICONS.map((one) => (
                    <Press
                      key={one}
                      label={one}
                      radius={14}
                      state={{ selected: one === icon }}
                      {...(one === icon ? { color: theme.tone } : {})}
                      onPress={() => {
                        tick()
                        setIcon(one)
                      }}
                      style={styles.icon}
                    >
                      <View style={styles.middle}>
                        <Icon
                          name={one}
                          size={22}
                          color={one === icon ? theme.onTone : theme.dim}
                        />
                      </View>
                    </Press>
                  ))}
                </View>
              </Fold>
              {taken && (
                <Text color="error" style={styles.note} accessibilityLiveRegion="polite">
                  {`There is a mailbox called ${called} already.`}
                </Text>
              )}
            </View>

            <View style={styles.part}>
              <Group title="Mail that shows up here" color="sheet">
                <Field
                  label="From"
                  value={want.from}
                  placeholder="ida@example.com, @shop.com"
                  keyboardType="email-address"
                  onChangeText={(from) => change({ from })}
                />
                <Field
                  label="Has the words"
                  value={want.words}
                  placeholder="invoice, receipt"
                  onChangeText={(words) => change({ words })}
                />
              </Group>
              <Text kind="label" weight={400} color="dim" style={styles.note}>
                Leave empty what doesn’t matter. A comma means “or”.
              </Text>
            </View>

            <View style={styles.part}>
              <Head text="Kind" />
              <Chips wrap ground="sheet" options={KINDS} on={want.kinds} onTurn={kinds} />
            </View>
            <View style={styles.part}>
              <Head text="Only" />
              <Chips
                wrap
                ground="sheet"
                options={ONLY}
                on={ONLY.filter((one) => want[one.value]).map((one) => one.value)}
                onTurn={only}
              />
            </View>

            <View>
              <Group color="sheet">
                <Item
                  icon="settings"
                  title="More"
                  {...(used && !more ? { value: `${used} used` } : {})}
                  end={<Arrow open={more} />}
                  onPress={() => setMore(!more)}
                />
              </Group>
              <Fold open={more} still={more}>
                <View style={styles.more}>
                  <Group color="sheet">
                    <Field
                      label="Sent to"
                      value={want.to}
                      placeholder="One of your addresses"
                      keyboardType="email-address"
                      onChangeText={(to) => change({ to })}
                    />
                    <Field
                      label="But never"
                      value={want.never}
                      placeholder="@ads.com, or a word in the subject"
                      onChangeText={(never) => change({ never })}
                    />
                    <Item
                      title="Where"
                      value={textOf(WHERE, want.where)}
                      onPress={choose('Where', WHERE, want.where, (where) =>
                        change({ where: where as Wanted['where'] }),
                      )}
                    />
                    <Item
                      title="How old"
                      value={textOf(DAYS, String(want.days))}
                      onPress={choose('How old', DAYS, String(want.days), (days) =>
                        change({ days: Number(days) }),
                      )}
                    />
                    {labels.length > 0 && (
                      <Item
                        title="Label"
                        value={label?.name ?? 'Doesn’t matter'}
                        onPress={choose(
                          'Label',
                          [
                            { value: '0', text: 'Doesn’t matter' },
                            ...labels.map((one) => ({ value: String(one.id), text: one.name })),
                          ],
                          String(want.label),
                          (one) => change({ label: Number(one) }),
                        )}
                      />
                    )}
                    <Item
                      title="What has to fit"
                      value={textOf(FITS, want.all ? 'all' : 'any')}
                      onPress={choose('What has to fit', FITS, want.all ? 'all' : 'any', (how) =>
                        change({ all: how === 'all' }),
                      )}
                    />
                  </Group>
                </View>
              </Fold>
            </View>

            <Shows want={want} />
            {old && (
              <Group color="sheet">
                <Item
                  danger
                  icon="trash"
                  title="Delete this mailbox"
                  text="Its mail stays"
                  onPress={() => dropCustom(old)}
                />
              </Group>
            )}
          </View>
        </ScrollView>
        <View style={styles.foot}>
          <Button
            wide
            look="main"
            text={old ? 'Save' : 'Create'}
            disabled={!called || taken || !wantsSomething(want)}
            onPress={save}
          />
        </View>
      </Animated.View>
    </View>
  )
}

const textOf = (options: Option[], value: string) =>
  options.find((one) => one.value === value)?.text ?? ''

const Head = ({ text }: { text: string }) => (
  <Text kind="label" weight={600} color="dim" style={styles.note} accessibilityRole="header">
    {text}
  </Text>
)

/** What would be in it right now, so one sees at once whether it is what one means. */
function Shows({ want }: { want: Wanted }) {
  const theme = useTheme()
  const [now, setNow] = useState<{ total: number; rows: ThreadRow[] } | null>(null)
  const something = wantsSomething(want)
  const said = JSON.stringify(want)
  useEffect(() => {
    if (!something) return setNow(null)
    let stale = false
    // Not with every letter that is typed.
    const timer = setTimeout(
      () =>
        void source.peek(want).then(
          (found) => !stale && setNow(found),
          () => {},
        ),
      200,
    )
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [said])
  const title = !something
    ? 'Pick something above'
    : !now
      ? 'Looking'
      : now.total === 1
        ? 'One mail fits right now'
        : `${now.total || 'No'} mails fit right now`
  return (
    <View style={[styles.shows, { backgroundColor: theme.sheet }]}>
      <Text weight={600} accessibilityLiveRegion="polite">
        {title}
      </Text>
      {something &&
        now?.rows.map((one) => (
          <View key={one.id} style={styles.row}>
            <Text kind="label" numberOfLines={1} style={styles.sender}>
              {one.sender}
            </Text>
            <Text kind="label" weight={400} color="dim" numberOfLines={1} style={styles.fill}>
              {one.subject}
            </Text>
            <Text kind="small" color="faint">
              {short(one.date)}
            </Text>
          </View>
        ))}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 12, paddingBottom: 20 },
  groups: { gap: 24 },
  part: { gap: 9 },
  note: { paddingHorizontal: SIDE + 2 },
  icons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    padding: 10,
    borderRadius: 22,
    borderCurve: 'continuous',
  },
  // Six of them in a row, so the last one is full too.
  icon: { width: '16.6%', height: 50 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  more: { paddingTop: 12 },
  shows: {
    gap: 8,
    paddingHorizontal: SIDE + 2,
    paddingVertical: 15,
    borderRadius: 22,
    borderCurve: 'continuous',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sender: { maxWidth: 120 },
  foot: { paddingHorizontal: SIDE, paddingTop: 8 },
})
