import { ScrollView, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets, useSafeAreaFrame } from 'react-native-safe-area-context'
import { goScope, goView, set, useApp } from '../data/store.ts'
import type { View as Box } from '../data/types.ts'
import { BOXES } from '../screens/Inbox.tsx'
import { APART, SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Big } from './Top.tsx'
import { MENU, menu } from './stage.ts'

const ORDER: Box[] = ['inbox', 'starred', 'snoozed', 'sent', 'drafts', 'archive', 'junk', 'trash']
const count = (n: number) => (n ? String(n) : '')

/** Lies under the page, which moves aside for it. */
export function Menu() {
  const theme = useTheme()
  const { width } = useSafeAreaFrame()
  const { top, bottom } = useSafeAreaInsets()
  const view = useApp((s) => s.view)
  const counts = useApp((s) => s.counts)
  const accounts = useApp((s) => s.accounts)
  const scope = useApp((s) => s.scope)
  const open = useApp((s) => s.menu)
  const numbers: Partial<Record<Box, number>> = {
    inbox: counts.unread,
    drafts: counts.drafts,
    junk: counts.junk,
  }
  // It comes along a little when the page moves, so the two don’t look glued together.
  const come = useAnimatedStyle(() => ({
    // Closed it is really gone, or it would show when the page steps back for a mail.
    opacity: menu.get() < 0.002 ? 0 : 0.4 + 0.6 * Math.min(1, menu.get()),
    transform: [{ translateX: -48 * (1 - menu.get()) }],
  }))
  return (
    <Animated.View
      aria-hidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      style={[styles.menu, { width: width * MENU, backgroundColor: theme.page }, come]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.inside,
          { paddingTop: top + 13, paddingBottom: bottom + 16 },
        ]}
      >
        <View style={styles.title}>
          <Big title="Mailboxes" />
        </View>
        <Group>
          {ORDER.map((one) => (
            <Item
              key={one}
              low
              icon={BOXES[one].icon}
              title={BOXES[one].name}
              end={count(numbers[one] ?? 0)}
              on={one === view}
              onPress={() => goView(one)}
            />
          ))}
        </Group>
        <Group>
          <Item low icon="accounts" title="All accounts" on={!scope} onPress={() => goScope(0)} />
          {accounts.map((one) => (
            <Item
              key={one.id}
              low
              icon="mail"
              title={one.email}
              end={count(one.unread)}
              on={scope === one.id}
              onPress={() => goScope(one.id)}
            />
          ))}
          <Item low icon="plus" title="Add account" onPress={() => set({ sub: { kind: 'add' } })} />
        </Group>
        <Group>
          <Item low icon="settings" title="Settings" onPress={() => set({ settingsOpen: true })} />
        </Group>
      </ScrollView>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  menu: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  inside: { paddingHorizontal: SIDE, gap: APART - 6 },
  title: { marginHorizontal: -SIDE, marginBottom: 6 - APART },
})
