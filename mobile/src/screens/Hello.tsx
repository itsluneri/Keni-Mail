import { useEffect, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context'
import { set, useApp } from '../data/store.ts'
import { Turn } from '../shell/Turn.tsx'
import { mix, TURN } from '../theme/motion.ts'
import { PANEL } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Button } from '../ui/Button.tsx'
import { Icon, type IconName } from '../ui/Icon.tsx'
import { Text } from '../ui/Text.tsx'

/** How much of the screen the card with the words takes. */
const CARD = 424
const DRIFT = { duration: 14_000, easing: Easing.inOut(Easing.sin) }

const GOOD: [icon: IconName, title: string, text: string][] = [
  ['lock', 'Only on your phone', 'Your mail comes straight from your provider, no server of ours.'],
  ['important', 'The important first', 'News and notifications stay apart.'],
  ['needs', 'Nothing forgotten', 'Keni shows you who still waits.'],
]

/** The very first pages, while there is no account yet: the night sky with the sign, and a card with words. */
export function Hello() {
  const theme = useTheme()
  const { width, height } = useSafeAreaFrame()
  const { top, bottom } = useSafeAreaInsets()
  const broken = useApp((s) => s.broken)
  const [step, setStep] = useState(0)
  const come = useSharedValue(0)
  const drift = useSharedValue(0)
  useEffect(() => {
    come.set(withDelay(120, withTiming(1, { ...TURN, duration: 700 })))
    drift.set(withRepeat(withTiming(1, DRIFT), -1, true))
  }, [come, drift])
  const card = CARD + bottom
  const sky = height - card + PANEL
  const sign = Math.min(width, sky) * 1.25
  const ground = useAnimatedStyle(() => ({
    transform: [
      { translateX: mix(-width * 0.06, width * 0.06, drift.get()) },
      { scale: mix(1.3, 1.42, drift.get()) },
    ],
  }))
  const moon = useAnimatedStyle(() => ({
    opacity: come.get(),
    transform: [{ translateY: 26 * (1 - come.get()) }],
  }))
  const up = useAnimatedStyle(() => ({ transform: [{ translateY: card * (1 - come.get()) }] }))
  return (
    <View style={[styles.fill, { backgroundColor: '#0B1FA8' }]}>
      <View style={[styles.sky, { height: sky }]}>
        <Animated.Image
          source={require('../../assets/icon-ground.png')}
          resizeMode="cover"
          style={[StyleSheet.absoluteFill, { width, height: sky }, ground]}
        />
        <Animated.View style={[styles.sign, { paddingTop: top, paddingBottom: PANEL }, moon]}>
          <Image
            source={require('../../assets/icon-sign.png')}
            style={{ width: sign, height: sign }}
            accessibilityIgnoresInvertColors
          />
        </Animated.View>
      </View>
      <Animated.View style={[styles.card, { height: card, backgroundColor: theme.page }, up]}>
        <View style={styles.fill}>
          <Turn id={String(step)} order={step}>
            <View
              style={[styles.page, { paddingBottom: bottom + 18, backgroundColor: theme.page }]}
            >
              {step === 0 ? (
                <>
                  <View style={styles.words}>
                    <Text kind="display" accessibilityRole="header">
                      Welcome to Keni
                    </Text>
                    <View style={styles.list}>
                      {GOOD.map(([icon, title, text]) => (
                        <View key={icon} style={styles.line}>
                          <View style={[styles.dot, { backgroundColor: theme.tone }]}>
                            <Icon name={icon} size={19} color={theme.onTone} />
                          </View>
                          <View style={styles.fill}>
                            <Text kind="strong" weight={600}>
                              {title}
                            </Text>
                            <Text kind="label" weight={400} color="dim">
                              {text}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                  <Button wide look="main" text="Get started" onPress={() => setStep(1)} />
                </>
              ) : (
                <>
                  <View style={styles.words}>
                    <Text kind="display" accessibilityRole="header">
                      Bring your mail
                    </Text>
                    <Text kind="body" color="dim">
                      {broken ||
                        'Keni is on your computer already? Scan one code there, and all your accounts come over at once.'}
                    </Text>
                  </View>
                  <View style={styles.ways}>
                    <Button
                      wide
                      look="main"
                      icon="qr"
                      text="Sync with my computer"
                      onPress={() => set({ sub: { kind: 'scan' } })}
                    />
                    <Button
                      wide
                      text="Add an account here"
                      onPress={() => set({ sub: { kind: 'add' } })}
                    />
                  </View>
                </>
              )}
            </View>
          </Turn>
        </View>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sky: { overflow: 'hidden' },
  sign: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: PANEL,
    borderTopRightRadius: PANEL,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  page: { flex: 1, paddingHorizontal: 22, paddingTop: 28 },
  words: { flex: 1, gap: 14 },
  list: { gap: 15, paddingTop: 4 },
  line: { flexDirection: 'row', gap: 13 },
  dot: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ways: { gap: 9 },
})
