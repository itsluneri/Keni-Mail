import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Keyboard, Linking, StyleSheet, View } from 'react-native'
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ADDRESS } from '../data/people.ts'
import { PROVIDERS, server, type Provider } from '../data/providers.ts'
import { addAccount, get, say, set, source } from '../data/store.ts'
import type { Found, Security, Server } from '../data/types.ts'
import { Big, Top, useTop } from '../shell/Top.tsx'
import { useScroll } from '../shell/stage.ts'
import { step } from '../shell/step.ts'
import { between, fade } from '../theme/motion.ts'
import { APART, BIG, EDGE, SEAM, SIDE, SMALL, TEXT } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button, Round, Wide } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { Fold } from '../ui/Fold.tsx'
import { Group, Item } from '../ui/Item.tsx'
import { Logo } from '../ui/Logo.tsx'
import { Press } from '../ui/Press.tsx'
import { Text } from '../ui/Text.tsx'
import { no, yes } from '../ui/buzz.ts'
import type { InputRef } from '../ui/refs.ts'
import { useSpring } from '../ui/useSpring.ts'

const close = () => set({ sub: null })

/** First who the mail is with, then how to sign in there. */
export function AddAccount() {
  const [provider, setProvider] = useState<Provider | null>(null)
  // It stays while it leaves, and what was typed is still there when someone comes back to it.
  const [last, setLast] = useState<Provider | null>(null)
  if (provider && provider !== last) setLast(provider)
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
    <View style={styles.fill}>
      <Step here={!provider} side={-1}>
        <Pick onPick={setProvider} />
      </Step>
      {last && (
        <Step key={last.id} here={!!provider} side={1}>
          <SignIn provider={last} here={!!provider} onBack={back} />
        </Step>
      )}
    </View>
  )
}

/** One of the steps. They pass each other sideways. */
function Step({ here, side, children }: { here: boolean; side: 1 | -1; children: ReactNode }) {
  const theme = useTheme()
  const [start] = useState(here && side < 0)
  const part = useSpring(here ? 1 : 0, fade.slow, start ? 1 : 0)
  const look = useAnimatedStyle(() => ({
    opacity: between(part.get(), 0.35, 1),
    transform: [{ translateX: side * 36 * (1 - part.get()) }],
  }))
  return (
    <Animated.View
      aria-hidden={!here}
      importantForAccessibility={here ? 'auto' : 'no-hide-descendants'}
      style={[
        StyleSheet.absoluteFill,
        { backgroundColor: theme.page, pointerEvents: here ? 'auto' : 'none' },
        look,
      ]}
    >
      {children}
    </Animated.View>
  )
}

function Pick({ onPick }: { onPick: (provider: Provider) => void }) {
  const theme = useTheme()
  const top = useTop()
  const { bottom } = useSafeAreaInsets()
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
  const rows = Math.ceil(PROVIDERS.length / 2)
  return (
    <>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: top, paddingBottom: bottom + 32 }}
      >
        <Big title="Add account" />
        <Text color="dim" style={styles.intro}>
          Who is your mail with?
        </Text>
        <View style={styles.tiles}>
          {PROVIDERS.map((one, n) => {
            const right = n % 2 === 1
            const row = Math.floor(n / 2)
            return (
              <Press
                key={one.id}
                radius={[
                  !row && !right ? BIG : SMALL,
                  !row && right ? BIG : SMALL,
                  row === rows - 1 && right ? BIG : SMALL,
                  row === rows - 1 && !right ? BIG : SMALL,
                ]}
                held={BIG}
                sink={0.97}
                color={theme.card}
                style={styles.tile}
                onPress={() => onPick(one)}
              >
                <View style={styles.inside}>
                  <Logo name={one.id} color={theme.text} />
                  <Text kind="strong" numberOfLines={1} style={styles.shrink}>
                    {one.name}
                  </Text>
                </View>
              </Press>
            )
          })}
        </View>
      </Animated.ScrollView>
      <Top title="Add account" y={y} left={<Round icon="back" label="Back" onPress={close} />} />
    </>
  )
}

const HOW: Record<Security, string> = { tls: 'SSL/TLS', starttls: 'STARTTLS' }

function SignIn({
  provider,
  here,
  onBack,
}: {
  provider: Provider
  here: boolean
  onBack: () => void
}) {
  const top = useTop()
  const { bottom } = useSafeAreaInsets()
  const y = useSharedValue(0)
  const onScroll = useScroll(y)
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
    if (!here) return
    const timer = setTimeout(() => first.current?.focus(), 320)
    return () => clearTimeout(timer)
  }, [here])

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
    if (!unknown && !oauth && !password && !source.demo) return setError(`Enter the ${secret}.`)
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
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: top, paddingBottom: 24 }}
      >
        <Big title={id === 'other' ? 'Other mailbox' : provider.name} />
        <View style={styles.form}>
          <Group>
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
              <Secret label={secret} value={password} onChange={setPassword} />
            )}
          </Group>
          {!!error && (
            <Text color="error" style={styles.note} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}
          <Text color="dim" style={styles.note}>
            {unknown
              ? 'Works with any mailbox that has IMAP. The servers are usually found for you.'
              : help}
          </Text>
          {link && !unknown && (
            <View style={styles.link}>
              <Button text={link.text} onPress={() => void Linking.openURL(link.url)} />
            </View>
          )}
          {id === 'other' && (
            <Fold open={!!found}>
              {found && (
                <View style={styles.servers}>
                  <Servers found={found} open={servers} onOpen={setServers} onChange={setFound} />
                </View>
              )}
            </Fold>
          )}
        </View>
      </Animated.ScrollView>
      <View style={styles.foot}>
        {source.demo && (
          <Text kind="small" color="dim" style={styles.demo}>
            Just the look for now: nothing gets signed in, and the new inbox stays empty.
          </Text>
        )}
        <Wide text={busy || label} busy={!!busy} onPress={() => void go()} />
      </View>
      <Top
        title={id === 'other' ? 'Other mailbox' : provider.name}
        y={y}
        left={<Round icon="back" label="Back" onPress={onBack} />}
      />
    </Animated.View>
  )
}

/** While the mail is made up nobody should type a real password anywhere. */
function Secret({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (text: string) => void
}) {
  if (!source.demo)
    return (
      <Field
        label={label}
        value={value}
        secureTextEntry
        autoComplete="password"
        onChangeText={onChange}
      />
    )
  return (
    <Press label={label} onPress={() => say('Not needed yet, the mail is made up')}>
      <View style={styles.off}>
        <Field label={label} value="" editable={false} placeholder="Not needed yet" />
      </View>
    </Press>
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
    <>
      <Group>
        <Item
          icon="globe"
          title={open ? 'Mail servers' : found.imap.host}
          {...(open ? {} : { text: found.smtp.host })}
          end={open ? 'Done' : 'Change'}
          onPress={() => onOpen(!open)}
        />
      </Group>
      <Fold open={open}>
        <View style={styles.lines}>
          {lines.map(([key, name]) => (
            <Group key={key}>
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
                end={HOW[found[key].security]}
                onPress={() =>
                  edit(key, { security: found[key].security === 'tls' ? 'starttls' : 'tls' })
                }
              />
            </Group>
          ))}
        </View>
      </Fold>
    </>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  intro: { paddingHorizontal: EDGE, marginTop: -12, paddingBottom: 18 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: SEAM, paddingHorizontal: SIDE },
  tile: { flexBasis: '40%', flexGrow: 1 },
  inside: {
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 16,
  },
  form: { paddingHorizontal: SIDE },
  note: { paddingHorizontal: TEXT - SIDE, paddingTop: 12 },
  link: { flexDirection: 'row', paddingHorizontal: TEXT - SIDE, paddingTop: 14 },
  servers: { paddingTop: APART - 4 },
  lines: { gap: 12, paddingTop: 12 },
  off: { pointerEvents: 'none' },
  foot: { paddingHorizontal: EDGE, paddingTop: 8, gap: 12 },
  demo: { textAlign: 'center' },
})
