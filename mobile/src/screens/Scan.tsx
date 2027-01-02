import { CameraView, useCameraPermissions } from 'expo-camera'
import { getRandomBytes } from 'expo-crypto'
import * as Device from 'expo-device'
import { useEffect, useRef, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { lines } from '../data/phone'
import { set, takeOver } from '../data/store.ts'
import { fetchAll, placeIn } from '../data/sync.ts'
import { useLanded } from '../shell/landed.ts'
import { Big, Top } from '../shell/Top.tsx'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button, IconButton } from '../ui/Button.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Text } from '../ui/Text.tsx'
import { Turning } from '../ui/Turning.tsx'
import { no, yes } from '../ui/buzz.ts'

const STEPS = [
  'Open Keni Mail on your computer',
  'Go to Settings, then Phone',
  'Show the code there and scan it',
]

/** Scans the code on the computer and takes over its accounts. */
export function Scan() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const landed = useLanded()
  const [may, ask] = useCameraPermissions()
  const [busy, setBusy] = useState(false)
  const [asks, setAsks] = useState(false)
  const [error, setError] = useState('')
  const last = useRef('')
  // Android asks right away. Our own button is only there for those who said no.
  const wondered = useRef(false)
  useEffect(() => {
    if (!landed || !may || may.granted || !may.canAskAgain || wondered.current) return
    // Once the page stands still. The question stops everything behind it.
    const timer = setTimeout(() => {
      wondered.current = true
      void ask()
    }, 350)
    return () => clearTimeout(timer)
  }, [landed, may, ask])
  const denied = !!may && !may.granted && landed && (wondered.current || !may.canAskAgain)

  const seen = async (text: string) => {
    // The camera says the same thing many times a second.
    if (busy || text === last.current) return
    last.current = text
    const place = placeIn(text)
    if (!place) return setError('That’s not a code from Keni Mail.')
    if (!lines) return setError('This works in the real app. Expo Go can’t do it.')
    setBusy(true)
    setError('')
    try {
      const name = Device.deviceName ?? 'Your phone'
      await takeOver(await fetchAll(lines, place, name, getRandomBytes, () => setAsks(true)))
      yes()
    } catch (problem) {
      no()
      setError(problem instanceof Error ? problem.message : 'That didn’t work.')
      setBusy(false)
      setAsks(false)
      // The same code may work on the next try.
      setTimeout(() => (last.current = ''), 2500)
    }
  }
  return (
    <View style={[styles.fill, { backgroundColor: theme.page }]}>
      <Top
        ground="page"
        left={<IconButton icon="back" label="Back" onPress={() => set({ sub: null })} />}
      />
      <View style={[styles.page, { paddingBottom: bottom + 16 }]}>
        <Big title="Scan the code" />
        <View style={[styles.window, { backgroundColor: theme.sheet }]}>
          {may?.granted && landed && (
            <CameraView
              style={StyleSheet.absoluteFill}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => void seen(data)}
            />
          )}
          {may?.granted && !busy && (
            <View style={styles.aim}>
              {CORNERS.map((corner, n) => (
                <View key={n} style={[styles.corner, corner]} />
              ))}
            </View>
          )}
          {denied && (
            <View style={styles.ask}>
              <View style={[styles.sign, { backgroundColor: theme.tone }]}>
                <Icon name="camera" size={28} color={theme.onTone} />
              </View>
              <Text kind="head" style={styles.center}>
                Keni can’t see the code
              </Text>
              <Text color="dim" style={styles.center}>
                It only uses the camera on this page, to read the code.
              </Text>
              <View style={styles.row}>
                <Button
                  look="main"
                  text="Allow the camera"
                  onPress={() => void (may.canAskAgain ? ask() : Linking.openSettings())}
                />
              </View>
            </View>
          )}
          {busy && (
            <View style={[styles.ask, StyleSheet.absoluteFill, { backgroundColor: theme.sheet }]}>
              <Turning size={34} />
              <Text kind="head" style={styles.center}>
                {asks ? 'Say yes on your computer' : 'Looking for your computer'}
              </Text>
              <Text color="dim" style={styles.center}>
                {asks ? 'It asks whether this is your phone.' : 'This only takes a moment.'}
              </Text>
            </View>
          )}
        </View>
        {error ? (
          <Text color="error" style={styles.note} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <View style={styles.steps} accessibilityRole="list">
          {STEPS.map((text, n) => (
            <View key={text} style={styles.step}>
              {/* A line leads from each number to the next. */}
              {n > 0 && <View style={[styles.lead, { backgroundColor: theme.soft }]} />}
              <View style={[styles.number, { backgroundColor: theme.tone }]}>
                <Text kind="small" weight={600} color="onTone" maxFontSizeMultiplier={1}>
                  {n + 1}
                </Text>
              </View>
              <Text style={styles.fill}>{text}</Text>
            </View>
          ))}
        </View>
        <Text kind="label" weight={400} color="dim" style={styles.note}>
          Both have to be in the same wifi. Your accounts go straight to your phone, encrypted.
          After that your phone gets its mail by itself.
        </Text>
      </View>
    </View>
  )
}

/** The four corners around the place for the code. */
const ROUND = 18
const CORNERS = [
  { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: ROUND },
  { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: ROUND },
  { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: ROUND },
  {
    right: 0,
    bottom: 0,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderBottomRightRadius: ROUND,
  },
] as const

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flex: 1, paddingHorizontal: 12, gap: 14 },
  window: {
    flex: 1,
    minHeight: 220,
    borderRadius: 28,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aim: { width: 210, height: 210 },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: '#FFFFFF' },
  ask: { alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  sign: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  row: { flexDirection: 'row', paddingTop: 12 },
  steps: { paddingHorizontal: SIDE + 2, paddingVertical: 4, gap: 16 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  number: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lead: { position: 'absolute', left: 12, top: -13, width: 2, height: 10, borderRadius: 1 },
  center: { textAlign: 'center' },
  note: { paddingHorizontal: SIDE + 2 },
})
