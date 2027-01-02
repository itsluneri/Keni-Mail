import { useEffect } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { askOnce, set, useApp } from '../data/store.ts'
import type { Account } from '../data/types.ts'
import { mix, TURN } from '../theme/motion.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button } from '../ui/Button.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { MakerLogo, makerOf } from '../ui/Logo.tsx'
import { Text } from '../ui/Text.tsx'
import { Turning } from '../ui/Turning.tsx'

const SAYS: Record<Account['state'], string> = {
  connecting: 'Connecting',
  syncing: 'Getting your mail',
  ready: 'Your mail is here',
  offline: 'Can’t be reached right now',
  auth: 'Needs you to sign in again',
}

/** After the code was scanned: every account that came over, and how far it is. */
export function Synced({ fresh }: { fresh: number }) {
  const theme = useTheme()
  const { top, bottom } = useSafeAreaInsets()
  const accounts = useApp((s) => s.accounts)
  const all = accounts.length > 0 && accounts.every((one) => one.state === 'ready')
  const part = useSharedValue(0)
  useEffect(() => part.set(withDelay(260, withTiming(1, { ...TURN, duration: 620 }))), [part])
  const ring = useAnimatedStyle(() => ({
    opacity: part.get(),
    transform: [{ scale: mix(0.6, 1, part.get()) }],
  }))
  const go = () => {
    set({ sub: null })
    askOnce()
  }
  return (
    <View
      style={[
        styles.fill,
        { backgroundColor: theme.page, paddingTop: top, paddingBottom: bottom + 18 },
      ]}
    >
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.page}>
        <View style={styles.head}>
          <Animated.View style={[styles.ring, { backgroundColor: theme.fill }, ring]}>
            <Icon name="check" size={38} color={theme.onFill} />
          </Animated.View>
          <Text kind="display" style={styles.center} accessibilityRole="header">
            {all ? 'All here' : 'You’re synced'}
          </Text>
          <Text kind="body" color="dim" style={styles.center}>
            {all
              ? 'Your phone gets its mail by itself now.'
              : fresh
                ? 'Your accounts came over. Now your phone gets their mail, you don’t have to wait for it.'
                : 'Your accounts were here already, and have the newest sign-in now.'}
          </Text>
        </View>
        <Group color="sheet">
          {accounts.map((one) => {
            const bad = one.state === 'offline' || one.state === 'auth'
            return (
              <Item
                key={one.id}
                sign={<MakerLogo of={makerOf(one.email)} size={25} />}
                title={one.email}
                text={bad && one.error ? one.error : SAYS[one.state]}
                end={
                  one.state === 'ready' ? (
                    <Icon name="check" size={21} color={theme.accent} />
                  ) : bad ? (
                    <Icon name="warning" size={20} color={theme.error} />
                  ) : (
                    <Turning />
                  )
                }
              />
            )
          })}
        </Group>
      </ScrollView>
      <View style={styles.foot}>
        <Button wide look="main" text="Open my inbox" onPress={go} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 12, paddingBottom: 20 },
  head: { alignItems: 'center', gap: 8, paddingTop: 52, paddingBottom: 32, paddingHorizontal: 16 },
  ring: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  center: { textAlign: 'center' },
  foot: { paddingHorizontal: 16, paddingTop: 8 },
})
