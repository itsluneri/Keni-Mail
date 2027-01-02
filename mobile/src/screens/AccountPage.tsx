import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fails, removeAccount, say, set, source, useApp } from '../data/store.ts'
import { Button } from '../ui/Button.tsx'
import { Text } from '../ui/Text.tsx'
import { SIDE } from '../theme/space.ts'
import { Big, Top } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { useTheme } from '../theme/theme.tsx'
import { IconButton } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { Group, Item } from '../ui/Item.tsx'

/** Everything about one account. What is typed counts at once. */
export function AccountPage({ id }: { id: number }) {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  const now = useApp((s) => s.accounts.find((one) => one.id === id))
  // It is still on its way out when the account is already gone.
  const [account] = useState(now)
  const [name, setName] = useState(now?.name ?? '')
  const [signature, setSignature] = useState(now?.signature ?? '')
  if (!account) return null
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Top
        ground="page"
        title={account.email}
        y={y}
        left={<IconButton icon="back" label="Back" onPress={() => set({ sub: null })} />}
      />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingBottom: bottom + 32 }]}
      >
        <Big title={account.email} {...(now ? { text: STATES[now.state] } : {})} />
        {now?.state === 'auth' && <Again id={id} oauth={now.oauth} why={now.error} />}
        {now?.state === 'offline' && !!now.error && (
          <Text color="dim" style={styles.why}>
            {now.error}
          </Text>
        )}
        <Group color="sheet">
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
        {!!now?.places.length && (
          <View style={styles.apart}>
            <Group title="Also writes from" color="sheet">
              {now.places.map((one) => (
                <Item key={one} icon="mail" title={one} />
              ))}
            </Group>
          </View>
        )}
        {!!now?.blocked.length && (
          <View style={styles.apart}>
            <Group title="Blocked" color="sheet">
              {now.blocked.map((one) => (
                <Item
                  key={one}
                  icon="nothing"
                  title={one}
                  end={
                    <Button
                      text="Unblock"
                      onPress={() => void source.block(id, one, false).catch(fails)}
                    />
                  }
                />
              ))}
            </Group>
          </View>
        )}
        <View style={styles.apart}>
          <Group color="sheet">
            <Item
              danger
              icon="trash"
              title="Remove from this phone"
              text="Your mail stays with your provider"
              onPress={() =>
                set({
                  sheet: {
                    kind: 'choose',
                    title: 'Remove this account?',
                    options: [
                      { value: 'yes', text: 'Remove it', icon: 'trash', danger: true },
                      { value: 'no', text: 'Keep it', icon: 'undo' },
                    ],
                    value: '',
                    pick: (value) => value === 'yes' && void removeAccount(id),
                  },
                })
              }
            />
          </Group>
        </View>
      </Animated.ScrollView>
    </View>
  )
}

const STATES = {
  connecting: 'Connecting',
  syncing: 'Getting new mail',
  ready: 'Up to date',
  offline: 'No connection',
  auth: 'Signed out',
} as const

/** The provider doesn’t take the password anymore. */
function Again({ id, oauth, why }: { id: number; oauth: boolean; why: string }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const go = async () => {
    setBusy(true)
    setError('')
    try {
      await source.renew(id, password)
      say('You’re signed in again')
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'That didn’t work.')
    }
    setBusy(false)
  }
  return (
    <View style={styles.again}>
      <Text color="error" style={styles.why}>
        {error || why || 'Your provider doesn’t let Keni Mail in anymore.'}
      </Text>
      {oauth ? (
        <Button
          wide
          look="main"
          icon="qr"
          text="Sync with my computer again"
          onPress={() => set({ sub: { kind: 'scan' } })}
        />
      ) : (
        <>
          <Group color="sheet">
            <Field
              label="Password or app password"
              value={password}
              secureTextEntry
              autoComplete="password"
              onChangeText={setPassword}
            />
          </Group>
          <Button
            wide
            look="main"
            text={busy ? 'Signing in' : 'Sign in again'}
            disabled={busy || !password}
            onPress={() => void go()}
          />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  again: { gap: 12, paddingBottom: 24 },
  why: { paddingHorizontal: SIDE + 2, paddingBottom: 12 },
  page: { paddingHorizontal: 12 },
  apart: { paddingTop: 20 },
})
