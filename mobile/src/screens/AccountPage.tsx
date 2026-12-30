import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { removeAccount, set, source, useApp } from '../data/store.ts'
import { Big, Top, useTop } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { APART, SIDE, TEXT } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Round } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Text } from '../ui/Text.tsx'

/** Everything about one account. What is typed counts at once. */
export function AccountPage({ id }: { id: number }) {
  const theme = useTheme()
  const top = useTop()
  const { bottom } = useSafeAreaInsets()
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  const only = useApp((s) => s.accounts.length < 2)
  const now = useApp((s) => s.accounts.find((one) => one.id === id))
  // It is still on its way out when the account is already gone.
  const [account] = useState(now)
  const [name, setName] = useState(now?.name ?? '')
  const [signature, setSignature] = useState(now?.signature ?? '')
  if (!account) return null
  const { email } = account
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: top, paddingBottom: bottom + 32 }}
      >
        <Big title={email} />
        <View style={styles.page}>
          <Group>
            <Field
              label="Your name"
              value={name}
              placeholder="Shown on mail you send"
              autoCapitalize="words"
              onChangeText={(text) => {
                setName(text)
                void source.editAccount(id, { name: text.trim() })
              }}
            />
            <Field
              label="Signature"
              value={signature}
              placeholder="Stands below every mail"
              multiline
              scrollEnabled={false}
              autoCapitalize="sentences"
              onChangeText={(text) => {
                setSignature(text)
                void source.editAccount(id, { signature: text.trim() })
              }}
            />
          </Group>
          {!only && (
            <View>
              <Group>
                <Item
                  danger
                  icon="trash"
                  title="Remove account"
                  onPress={() =>
                    set({
                      sheet: {
                        kind: 'choose',
                        title: `Remove ${email}?`,
                        options: [
                          { value: 'yes', text: 'Remove account', icon: 'trash', danger: true },
                          { value: 'no', text: 'Keep it', icon: 'close' },
                        ],
                        value: '',
                        pick: (value) => value === 'yes' && void removeAccount(id),
                      },
                    })
                  }
                />
              </Group>
              <Text color="dim" style={styles.note}>
                Only from this phone. Your mail stays with your provider.
              </Text>
            </View>
          )}
        </View>
      </Animated.ScrollView>
      <Top
        title={email}
        y={y}
        left={<Round icon="back" label="Back" onPress={() => set({ sub: null })} />}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: SIDE, gap: APART },
  note: { paddingHorizontal: TEXT - SIDE, paddingTop: 10 },
})
