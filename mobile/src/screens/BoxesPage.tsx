import { StyleSheet, View } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Box } from '../data/boxes.ts'
import {
  allBoxes,
  askBox,
  fails,
  refresh,
  say,
  set,
  showBox,
  source,
  useApp,
} from '../data/store.ts'
import { Big, Top } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { IconButton } from '../ui/Button.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Switch } from '../ui/Switch.tsx'
import { Text } from '../ui/Text.tsx'

/** Which mailboxes stand above the list, and the ones somebody made. */
export function BoxesPage() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  const accounts = useApp((s) => s.accounts)
  const hidden = useApp((s) => s.settings.hidden)
  const boxes = allBoxes({ accounts, scope: 0 })
  const line = (box: Box) => {
    const on = !hidden.includes(box.key)
    const turn = () => showBox(box.key, !on)
    // Something has to be there when the app opens.
    const first = box.key === 'inbox'
    const made = box.key.startsWith('box:')
    return (
      <Item
        key={box.key}
        icon={box.icon}
        title={box.name}
        {...(first ? { text: 'Always there' } : {})}
        {...(first ? {} : { onPress: made ? () => change(box) : turn })}
        end={first ? undefined : <Switch on={on} label={`Show ${box.name}`} onChange={turn} />}
      />
    )
  }
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Top
        ground="page"
        title="Mailboxes"
        y={y}
        left={<IconButton icon="back" label="Back" onPress={() => set({ sub: null })} />}
      />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingBottom: bottom + 32 }]}
      >
        <Big title="Mailboxes" text="What’s off is still under the three dots" />
        <View style={styles.groups}>
          <Group color="sheet">
            {boxes.filter((one) => !one.key.startsWith('box:')).map(line)}
          </Group>
          {accounts.map((one) => {
            const own = one.boxes.flatMap(({ id }) =>
              boxes.filter((box) => box.key === `box:${id}`),
            )
            return (
              <Group
                key={one.id}
                title={accounts.length > 1 ? one.email : 'Your own'}
                color="sheet"
              >
                {own.map(line)}
                <Item icon="plus" title="New mailbox" onPress={() => askBox(one.id)} />
              </Group>
            )
          })}
          <Text kind="label" weight={400} color="dim" style={styles.note}>
            Your own mailboxes are saved with your provider, so you have them on every device.
          </Text>
        </View>
      </Animated.ScrollView>
    </View>
  )
}

/** What one can do with a mailbox of one’s own. */
function change(box: Box) {
  const id = Number(box.key.slice(4))
  set({
    sheet: {
      kind: 'choose',
      title: box.name,
      value: '',
      options: [
        { value: 'name', text: 'Rename', icon: 'write' },
        { value: 'delete', text: 'Delete, its mail goes to Archive', icon: 'trash', danger: true },
      ],
      pick: (what) => {
        if (what === 'delete')
          return void source.removeBox(id).then(async () => {
            await refresh()
            say(`${box.name} is gone`)
          }, fails)
        set({
          sheet: {
            kind: 'name',
            title: 'Rename',
            value: box.name,
            label: 'Name',
            go: async (name) => {
              await source.renameBox(id, name)
              await refresh()
            },
          },
        })
      },
    },
  })
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 12 },
  groups: { gap: 24 },
  note: { paddingHorizontal: SIDE + 2, marginTop: -10 },
})
