import { useEffect, useState } from 'react'
import { AppState, Image, Linking, StyleSheet, View } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { allowed } from '../data/notify.ts'
import {
  allowNotifications,
  fails,
  set,
  source,
  tune,
  useApp,
  type Option,
  type Settings as All,
  type Swipe,
} from '../data/store.ts'
import type { Habits } from '../data/types.ts'
import { Big, Top } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { IconButton } from '../ui/Button.tsx'
import type { IconName } from '../ui/Icon.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { MakerLogo, makerOf } from '../ui/Logo.tsx'
import { Switch } from '../ui/Switch.tsx'
import { Text } from '../ui/Text.tsx'
import { SWIPES } from './MailRow.tsx'

const THEMES: Option[] = [
  { value: 'system', text: 'Like the phone', icon: 'phone' },
  { value: 'light', text: 'Light', icon: 'sun' },
  { value: 'dark', text: 'Dark', icon: 'moon' },
]
const NOTIFY: Option[] = [
  { value: 'important', text: 'Important mail and codes', icon: 'important' },
  { value: 'all', text: 'All mail', icon: 'mail' },
  { value: 'none', text: 'Nothing', icon: 'nothing' },
]
const PREVIEW: Option[] = [
  { value: 'off', text: 'Only the subject' },
  { value: 'short', text: 'Next to the subject' },
  { value: 'long', text: 'A line of its own' },
]
const TAKE_BACK: Option[] = [
  { value: '0', text: 'Never' },
  ...[6, 15, 30].map((one) => ({ value: String(one), text: `For ${one} seconds` })),
]
const MOVES: Option[] = (Object.keys(SWIPES) as Swipe[]).map((value) => ({
  value,
  text: SWIPES[value].text,
  icon: SWIPES[value].icon,
}))

/** A line that shows what was chosen, and lets one choose again. */
function Choice<K extends keyof All>({
  of,
  icon,
  title,
  options,
  read = (value) => value as All[K],
}: {
  of: K
  icon: IconName
  title: string
  options: Option[]
  read?: (value: string) => All[K]
}) {
  const now = String(useApp((s) => s.settings[of]))
  return (
    <Item
      icon={icon}
      title={title}
      value={options.find((one) => one.value === now)?.text ?? ''}
      onPress={() =>
        set({
          sheet: {
            kind: 'choose',
            title,
            options,
            value: now,
            pick: (value) => tune({ [of]: read(value) }),
          },
        })
      }
    />
  )
}

/** A line that is on or off. */
function Toggle({
  of,
  icon,
  title,
  text,
}: {
  of: 'logos' | 'headings' | 'pictures' | 'buzz'
  icon: IconName
  title: string
  text?: string
}) {
  const on = useApp((s) => s.settings[of])
  const turn = () => tune({ [of]: !on })
  return (
    <Item
      icon={icon}
      title={title}
      text={text}
      onPress={turn}
      end={<Switch on={on} label={title} onChange={turn} />}
    />
  )
}

/** Whether Android lets them through. Somebody may change that in the settings of the phone. */
function useAllowed() {
  const [yes, setYes] = useState(true)
  const asked = useApp((s) => s.settings.asked)
  useEffect(() => {
    const look = () => void allowed().then(setYes)
    look()
    const listener = AppState.addEventListener('change', look)
    return () => listener.remove()
  }, [asked])
  return yes
}

export function Settings() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const accounts = useApp((s) => s.accounts)
  const yes = useAllowed()
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Top
        ground="page"
        title="Settings"
        y={y}
        left={<IconButton icon="back" label="Back" onPress={() => set({ settingsOpen: false })} />}
      />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingBottom: bottom + 32 }]}
      >
        <Big title="Settings" />
        <View style={styles.groups}>
          <Group title="Accounts" color="sheet">
            {accounts.map((one) => (
              <Item
                key={one.id}
                sign={<MakerLogo of={makerOf(one.email)} size={25} />}
                title={one.email}
                text={one.unread ? `${one.unread} unread` : 'All read'}
                onPress={() => set({ sub: { kind: 'account', id: one.id } })}
              />
            ))}
            <Item icon="plus" title="Add account" onPress={() => set({ sub: { kind: 'add' } })} />
            <Item
              icon="qr"
              title="Sync with your computer"
              text="Get its accounts with one code"
              onPress={() => set({ sub: { kind: 'scan' } })}
            />
          </Group>
          <Group title="Notifications" color="sheet">
            {!yes && (
              <Item
                danger
                icon="bell"
                title="Your phone blocks them"
                text="Tap to allow them for Keni Mail"
                onPress={() => void allowNotifications()}
              />
            )}
            <Choice of="notify" icon="bell" title="Tell me about" options={NOTIFY} />
            <Toggle
              of="buzz"
              icon="phone"
              title="Vibrate"
              text="When a swipe counts or a mail was sent"
            />
          </Group>
          <Group title="Look" color="sheet">
            <Choice of="theme" icon="palette" title="Light or dark" options={THEMES} />
            <Choice of="preview" icon="text" title="Preview of the text" options={PREVIEW} />
            <Toggle of="headings" icon="date" title="Headings like Today" />
            <Toggle of="logos" icon="tag" title="Logos" />
          </Group>
          <Group title="Mail" color="sheet">
            <Item
              icon="folder"
              title="Mailboxes"
              text="Add your own, or hide some"
              onPress={() => set({ sub: { kind: 'boxes' } })}
            />
            <Item
              icon="leave"
              title="Newsletters"
              text="See them all, and leave them"
              onPress={() => set({ sub: { kind: 'lists' } })}
            />
            <Choice of="right" icon="forth" title="Swipe to the right" options={MOVES} />
            <Choice of="left" icon="back" title="Swipe to the left" options={MOVES} />
            <Choice
              of="undoSeconds"
              icon="undo"
              title="Take back sent mail"
              options={TAKE_BACK}
              read={Number}
            />
            <Toggle
              of="pictures"
              icon="image"
              title="Load pictures"
              text="Senders can tell when you do"
            />
          </Group>
          <ByItself />
          <Group title="Help" color="sheet">
            <Item
              icon="help"
              title="Support"
              text="support@keni.app"
              onPress={() =>
                void Linking.openURL('mailto:support@keni.app?subject=Keni%20on%20my%20phone')
              }
            />
          </Group>
          <View style={styles.about}>
            <Image source={require('../../assets/icon.png')} style={styles.icon} />
            <Text kind="small" color="faint">
              Keni Mail 0.1.1
            </Text>
          </View>
        </View>
      </Animated.ScrollView>
    </View>
  )
}

const SPAM: Option[] = [
  { value: 'move', text: 'Move it to Spam', icon: 'spam' },
  { value: 'warn', text: 'Only warn me', icon: 'warning' },
  { value: 'off', text: 'Leave it to my provider', icon: 'nothing' },
]
const FOLLOW: Option[] = [
  { value: '0', text: 'Never' },
  ...[2, 3, 5, 7].map((one) => ({ value: String(one), text: `After ${one} days` })),
]

/** What Keni does without being asked. The mail engine keeps these itself. */
function ByItself() {
  const [now, setNow] = useState<Habits | null>(null)
  const changed = useApp((s) => s.version)
  useEffect(() => {
    let stale = false
    void source.habits().then((found) => !stale && setNow(found))
    return () => {
      stale = true
    }
  }, [changed])
  const tell = (patch: Partial<Habits>) => {
    if (now) setNow({ ...now, ...patch })
    void source.tuneHabits(patch).catch(fails)
  }
  const choose = (title: string, options: Option[], value: string, pick: (value: string) => void) =>
    set({ sheet: { kind: 'choose', title, options, value, pick } })
  const named = (options: Option[], value: unknown) =>
    options.find((one) => one.value === String(value))?.text ?? ''
  return (
    <Group title="By itself" color="sheet">
      <Item
        icon="spam"
        title="Spam and scams"
        value={named(SPAM, now?.spam ?? 'move')}
        onPress={() =>
          choose('Spam and scams', SPAM, now?.spam ?? 'move', (spam) =>
            tell({ spam: spam as Habits['spam'] }),
          )
        }
      />
      <Item
        icon="needs"
        title="Remind me when nobody answers"
        value={named(FOLLOW, now?.followDays ?? 3)}
        onPress={() =>
          choose('Remind me when nobody answers', FOLLOW, String(now?.followDays ?? 3), (days) =>
            tell({ followDays: Number(days) }),
          )
        }
      />
      <Item
        icon="date"
        title="Hide deliveries"
        text="They come back on the day of the parcel"
        onPress={() => tell({ parcels: !now?.parcels })}
        end={
          <Switch
            on={!!now?.parcels}
            label="Hide deliveries"
            onChange={() => tell({ parcels: !now?.parcels })}
          />
        }
      />
    </Group>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 12 },
  groups: { gap: 24 },
  about: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: SIDE + 2 },
  icon: { width: 24, height: 24 },
})
