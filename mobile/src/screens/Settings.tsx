import { Image, StyleSheet, View } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { mayNotify } from '../data/notify.ts'
import {
  set,
  tryNotification,
  tune,
  useApp,
  type Notify,
  type Option,
  type Swipe,
} from '../data/store.ts'
import { Big, Top, useTop } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { APART, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { hasWallpaper } from '../theme/wallpaper'
import { Round } from '../ui/Button.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Switch } from '../ui/Switch.tsx'
import { Text } from '../ui/Text.tsx'
import { tick } from '../ui/buzz.ts'
import { SWIPES } from './MailRow.tsx'

const THEMES: Option[] = [
  { value: 'system', text: 'Like the phone', icon: 'phone' },
  { value: 'light', text: 'Light', icon: 'sun' },
  { value: 'dark', text: 'Dark', icon: 'moon' },
]
const NOTIFY: Option[] = [
  { value: 'important', text: 'Important and codes', icon: 'star' },
  { value: 'all', text: 'Everything', icon: 'mail' },
  { value: 'none', text: 'Off', icon: 'leave' },
]
const TIMES: Option[] = [5, 10, 20].map((one) => ({ value: String(one), text: `${one} seconds` }))
const MOVES: Option[] = (Object.keys(SWIPES) as Swipe[]).map((value) => ({
  value,
  text: SWIPES[value].text,
  icon: SWIPES[value].icon,
}))

const choose = (title: string, options: Option[], value: string, pick: (value: string) => void) =>
  set({ sheet: { kind: 'choose', title, options, value, pick } })

export function Settings() {
  const theme = useTheme()
  const top = useTop()
  const { bottom } = useSafeAreaInsets()
  const settings = useApp((s) => s.settings)
  const accounts = useApp((s) => s.accounts)
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  const turn = (key: 'wallpaper' | 'preview' | 'buzz') => () => {
    tune({ [key]: !settings[key] })
    tick()
  }
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingTop: top, paddingBottom: bottom + 32 }]}
      >
        <View style={styles.title}>
          <Big title="Settings" />
        </View>
        <Group>
          <View style={styles.app}>
            <Image source={require('../../assets/icon.png')} style={styles.icon} />
            <View style={styles.fill}>
              <Text kind="strong">Keni Mail</Text>
              <Text color="dim">0.1.0, with made-up mail</Text>
            </View>
          </View>
        </Group>
        <Group>
          {accounts.map((one) => (
            <Item
              key={one.id}
              icon="mail"
              title={one.email}
              end={<Icon name="right" size={18} color={theme.faint} />}
              onPress={() => set({ sub: { kind: 'account', id: one.id } })}
            />
          ))}
          <Item icon="plus" title="Add account" onPress={() => set({ sub: { kind: 'add' } })} />
        </Group>
        <Group>
          <Item
            icon="palette"
            title="Theme"
            end={THEMES.find((one) => one.value === settings.theme)?.text ?? ''}
            onPress={() =>
              choose('Theme', THEMES, settings.theme, (value) =>
                tune({ theme: value as typeof settings.theme }),
              )
            }
          />
          {hasWallpaper && (
            <Item
              icon="drop"
              title="Color from the wallpaper"
              onPress={turn('wallpaper')}
              end={
                <Switch
                  on={settings.wallpaper}
                  label="Color from the wallpaper"
                  onChange={turn('wallpaper')}
                />
              }
            />
          )}
          <Item
            icon="lines"
            title="Preview line"
            onPress={turn('preview')}
            end={<Switch on={settings.preview} label="Preview line" onChange={turn('preview')} />}
          />
        </Group>
        <Group>
          <Item
            icon="buzz"
            title="Notifications"
            end={NOTIFY.find((one) => one.value === settings.notify)?.text ?? ''}
            onPress={() =>
              choose('Notifications', NOTIFY, settings.notify, (value) => {
                tune({ notify: value as Notify })
                if (value !== 'none') void mayNotify()
              })
            }
          />
          <Item icon="copy" title="Try one with a code" onPress={() => void tryNotification()} />
        </Group>
        <Group>
          <Item
            icon="forth"
            title="Swipe right"
            end={SWIPES[settings.right].text}
            onPress={() =>
              choose('Swipe right', MOVES, settings.right, (value) =>
                tune({ right: value as Swipe }),
              )
            }
          />
          <Item
            icon="back"
            title="Swipe left"
            end={SWIPES[settings.left].text}
            onPress={() =>
              choose('Swipe left', MOVES, settings.left, (value) => tune({ left: value as Swipe }))
            }
          />
          <Item
            icon="reply"
            title="Undo sending"
            end={`${settings.undoSeconds} seconds`}
            onPress={() =>
              choose('Undo sending', TIMES, String(settings.undoSeconds), (value) =>
                tune({ undoSeconds: Number(value) }),
              )
            }
          />
          <Item
            icon="phone"
            title="Vibration"
            onPress={turn('buzz')}
            end={<Switch on={settings.buzz} label="Vibration" onChange={turn('buzz')} />}
          />
        </Group>
      </Animated.ScrollView>
      <Top
        title="Settings"
        y={y}
        left={<Round icon="back" label="Back" onPress={() => set({ settingsOpen: false })} />}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: SIDE, gap: APART },
  title: { marginHorizontal: -SIDE, marginBottom: -APART },
  app: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14 },
  icon: { width: 44, height: 44 },
})
