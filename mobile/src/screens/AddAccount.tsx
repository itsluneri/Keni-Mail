import { useEffect, useRef, useState } from 'react'
import { Keyboard, Linking, ScrollView, StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ADDRESS } from '../data/people.ts'
import { PROVIDERS, server, type Provider } from '../data/providers.ts'
import { addAccount, get, set, source } from '../data/store.ts'
import type { Found, Security, Server } from '../data/types.ts'
import { Big, Top } from '../shell/Top.tsx'
import { Turn } from '../shell/Turn.tsx'
import { step } from '../shell/step.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Arrow } from '../ui/Arrow.tsx'
import { Button, IconButton } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { MakerLogo } from '../ui/Logo.tsx'
import { Text } from '../ui/Text.tsx'
import { no, yes } from '../ui/buzz.ts'
import type { InputRef } from '../ui/refs.ts'

const close = () => set({ sub: null })

/** First who the mail is with, then how to sign in there. */
export function AddAccount() {
  const theme = useTheme()
  const [provider, setProvider] = useState<Provider | null>(null)
  const back = () => {
    if (!provider) return false
    Keyboard.dismiss()
    setProvider(null)
    return true
  }
  useEffect(() => {
    step.current = back
    return () => {
      step.current = null
    }
  })
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Top
        ground="page"
        left={<IconButton icon="back" label="Back" onPress={() => void (back() || close())} />}
      />
      <View style={styles.pages}>
        <Turn id={provider?.id ?? ''} order={provider ? 1 : 0}>
          <View style={[styles.fill, { backgroundColor: theme.page }]}>
            {provider ? <SignIn provider={provider} /> : <Pick onPick={setProvider} />}
          </View>
        </Turn>
      </View>
    </View>
  )
}

function Pick({ onPick }: { onPick: (provider: Provider) => void }) {
  const { bottom } = useSafeAreaInsets()
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.page, { paddingBottom: bottom + 24 }]}
    >
      <Big title="Add account" text="Who is your mail with?" />
      <Group color="sheet">
        {PROVIDERS.map((one) => (
          <Item
            key={one.id}
            sign={<MakerLogo of={one.id} size={26} />}
            title={one.id === 'other' ? 'Another one' : one.name}
            {...(one.id === 'other' ? { text: 'Works with any mailbox that has IMAP' } : {})}
            onPress={() => onPick(one)}
          />
        ))}
      </Group>
    </ScrollView>
  )
}

const HOW: Record<Security, string> = { tls: 'SSL/TLS', starttls: 'STARTTLS' }

function SignIn({ provider }: { provider: Provider }) {
  const { bottom } = useSafeAreaInsets()
  const { height } = useReanimatedKeyboardAnimation()
  const above = useAnimatedStyle(() => ({ paddingBottom: Math.max(bottom, -height.get()) + 12 }))

  const { id, oauth, secret, help, link } = provider
  const [email, setEmail] = useState('')
  const [name, setName] = useState(get().accounts[0]?.name ?? '')
  const [password, setPassword] = useState('')
  const [found, setFound] = useState<Found | null>(
    provider.imap
      ? { provider: id, imap: server(provider.imap, 993), smtp: server(provider.smtp, 465) }
      : null,
  )
  const [servers, setServers] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const first = useRef<InputRef>(null)
  const second = useRef<InputRef>(null)

  useEffect(() => {
    const timer = setTimeout(() => first.current?.focus(), 460)
    return () => clearTimeout(timer)
  }, [])

  // Of all others the servers have to be looked up first.
  const unknown = id === 'other' && !found
  const label = unknown ? 'Continue' : oauth ? `Sign in with ${oauth}` : 'Add account'

  const go = async () => {
    if (busy) return
    const address = email.trim().toLowerCase()
    if (!ADDRESS.test(address)) {
      no()
      first.current?.focus()
      return setError('Enter your full email address.')
    }
    if (get().accounts.some((one) => one.email === address))
      return setError('This account is already here.')
    if (!unknown && !oauth && !password) return setError(`Enter the ${secret}.`)
    setError('')
    Keyboard.dismiss()
    try {
      if (unknown) {
        setBusy('Looking for your provider')
        setFound(await source.discover(address))
        return
      }
      setBusy('Signing in')
      const where = found ?? (await source.discover(address))
      await addAccount({ ...where, provider: id, email: address, name: name.trim(), password })
      yes()
    } catch (problem) {
      no()
      setError(problem instanceof Error ? problem.message : 'That didn’t work.')
    } finally {
      setBusy('')
    }
  }

  return (
    <Animated.View style={[styles.fill, above]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.form}
      >
        <View style={styles.who}>
          <MakerLogo of={id} size={34} />
          <Text kind="display">{id === 'other' ? 'Your mailbox' : provider.name}</Text>
        </View>
        <Group color="sheet">
          <Field
            ref={first}
            label="Email"
            value={email}
            placeholder={provider.hint}
            keyboardType="email-address"
            autoComplete="email"
            returnKeyType="next"
            onChangeText={(text) => {
              setEmail(text)
              setError('')
              if (id === 'other') setFound(null)
            }}
            onSubmitEditing={() => second.current?.focus()}
          />
          <Field
            ref={second}
            label="Your name"
            value={name}
            placeholder="Shown on mail you send"
            autoCapitalize="words"
            returnKeyType="done"
            onChangeText={setName}
          />
          {!oauth && !unknown && (
            <Field
              label={secret}
              value={password}
              secureTextEntry
              autoComplete="password"
              returnKeyType="done"
              onChangeText={setPassword}
              onSubmitEditing={() => void go()}
            />
          )}
        </Group>
        {!!error && (
          <Text color="error" style={styles.note} accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
        <Text weight={400} color="dim" style={styles.note}>
          {unknown ? 'The servers are usually found for you.' : help}
        </Text>
        {link && !unknown && (
          <View style={styles.link}>
            <Button text={link.text} onPress={() => void Linking.openURL(link.url)} />
          </View>
        )}
        {id === 'other' && (
          <Fold open={!!found}>
            {found && (
              <Servers found={found} open={servers} onOpen={setServers} onChange={setFound} />
            )}
          </Fold>
        )}
      </ScrollView>
      <View style={styles.foot}>
        <Button wide look="main" text={busy || label} disabled={!!busy} onPress={() => void go()} />
      </View>
    </Animated.View>
  )
}

function Servers({
  found,
  open,
  onOpen,
  onChange,
}: {
  found: Found
  open: boolean
  onOpen: (open: boolean) => void
  onChange: (found: Found) => void
}) {
  const lines = [
    ['imap', 'Incoming'],
    ['smtp', 'Outgoing'],
  ] as const
  const edit = (key: 'imap' | 'smtp', patch: Partial<Server>) =>
    onChange({ ...found, [key]: { ...found[key], ...patch } })
  return (
    <View>
      <Group color="sheet">
        <Item
          icon="globe"
          title="Mail servers"
          text={`${found.imap.host}, ${found.smtp.host}`}
          end={<Arrow open={open} />}
          onPress={() => onOpen(!open)}
        />
      </Group>
      <Fold open={open}>
        <View style={styles.lines}>
          {lines.map(([key, name]) => (
            <Group key={key} color="sheet">
              <Field
                label={name}
                value={found[key].host}
                keyboardType="url"
                onChangeText={(host) => edit(key, { host: host.trim() })}
              />
              <Field
                label="Port"
                value={String(found[key].port || '')}
                keyboardType="number-pad"
                onChangeText={(port) => edit(key, { port: Number(port.replace(/\D/g, '')) })}
              />
              <Item
                title="Encryption"
                value={HOW[found[key].security]}
                onPress={() =>
                  edit(key, { security: found[key].security === 'tls' ? 'starttls' : 'tls' })
                }
              />
            </Group>
          ))}
        </View>
      </Fold>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pages: { flex: 1, overflow: 'hidden' },
  page: { paddingHorizontal: 12 },
  form: { paddingHorizontal: 12, paddingBottom: 24, gap: 14 },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: SIDE + 2,
    paddingTop: 20,
    paddingBottom: 6,
  },
  note: { paddingHorizontal: SIDE + 2 },
  link: { flexDirection: 'row', paddingHorizontal: SIDE },
  lines: { gap: 12, paddingTop: 12 },
  foot: { paddingHorizontal: SIDE, paddingTop: 8, gap: 12 },
})
