import { requireOptionalNativeModule } from 'expo'
import { Platform, Vibration } from 'react-native'
import { get } from '../data/store.ts'

type Haptics = typeof import('expo-haptics')

/**
 * The phone’s own feedback, tuned by its maker and switched off with the rest of it. Expo Go for
 * Android comes without that part, so there the motor has to be started by hand.
 */
const haptics: Haptics | null = requireOptionalNativeModule('ExpoHaptics')
  ? (require('expo-haptics') as Haptics)
  : null

/**
 * Only for moments that mean something. A buzz for every tap says nothing and gets annoying.
 * The numbers are for the motor: how long it waits, runs, waits and runs, in milliseconds.
 */
const FEELS = {
  /** One more or one less was chosen. */
  tick: { android: 'Segment_Tick', ios: 'light', motor: [0, 9] },
  /** From here on letting go does something. */
  snap: { android: 'Context_Click', ios: 'medium', motor: [0, 14] },
  /** Something was picked up. */
  thump: { android: 'Long_Press', ios: 'heavy', motor: [0, 24] },
  /** It worked. Two quick ones, and the second one lands. */
  yes: { android: 'Confirm', ios: 'success', motor: [0, 8, 75, 18] },
  /** That didn’t work. */
  no: { android: 'Reject', ios: 'error', motor: [0, 18, 60, 18, 60, 18] },
} as const

const STEPS = { light: 'Light', medium: 'Medium', heavy: 'Heavy' } as const

function feel(name: keyof typeof FEELS) {
  if (Platform.OS === 'web' || !get().settings.buzz) return
  const { android, ios, motor } = FEELS[name]
  if (!haptics) return Vibration.vibrate([...motor])
  const done =
    Platform.OS === 'android'
      ? haptics.performAndroidHapticsAsync(haptics.AndroidHaptics[android])
      : ios === 'success' || ios === 'error'
        ? haptics.notificationAsync(
            haptics.NotificationFeedbackType[ios === 'success' ? 'Success' : 'Error'],
          )
        : haptics.impactAsync(haptics.ImpactFeedbackStyle[STEPS[ios]])
  done.catch(() => {})
}

export const tick = () => feel('tick')
export const snap = () => feel('snap')
export const thump = () => feel('thump')
export const yes = () => feel('yes')
export const no = () => feel('no')
