import { Linking, LogBox, Platform } from 'react-native'
import { palette } from '../theme/palette.ts'
import { spaced } from './sense.ts'
import type { ThreadRow } from './types.ts'

type Library = typeof import('expo-notifications')
type Response = import('expo-notifications').NotificationResponse

/** What a tap on a notification or on one of its buttons means. */
export type Tap =
  | { kind: 'open'; id: string }
  | { kind: 'copy'; code: string }
  | { kind: 'archive'; id: string }
  | { kind: 'reply'; id: string; text: string }

const CHANNEL = 'mail'
const BLUE = palette(false).accent

/** Expo Go complains about push there, which isn’t used. */
LogBox.ignoreLogs([/expo-notifications/])

// Loaded late, so the app starts just the same where there are no notifications.
let library: Library | null | undefined
function load() {
  if (library !== undefined) return library
  try {
    library = Platform.OS === 'web' ? null : (require('expo-notifications') as Library)
  } catch {
    library = null
  }
  return library
}

function read(response: Response): Tap | null {
  const { id, code } = response.notification.request.content.data as { id?: string; code?: string }
  const { actionIdentifier: action, userText } = response
  if (action === 'copy') return code ? { kind: 'copy', code } : null
  if (!id) return null
  if (action === 'archive') return { kind: 'archive', id }
  if (action === 'reply')
    return userText?.trim() ? { kind: 'reply', id, text: userText.trim() } : null
  return { kind: 'open', id }
}

/** Gets the buttons ready and listens for taps. */
export async function startNotifications(onTap: (tap: Tap) => void) {
  const all = load()
  if (!all) return
  all.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  })
  const quiet = { opensAppToForeground: false }
  await Promise.all([
    all.setNotificationChannelAsync(CHANNEL, {
      name: 'New mail',
      importance: all.AndroidImportance.HIGH,
      vibrationPattern: [0, 40, 60, 40],
      lightColor: BLUE,
    }),
    all.setNotificationCategoryAsync('code', [
      { identifier: 'copy', buttonTitle: 'Copy code', options: quiet },
    ]),
    all.setNotificationCategoryAsync('person', [
      {
        identifier: 'reply',
        buttonTitle: 'Reply',
        textInput: { submitButtonTitle: 'Send', placeholder: 'Write something' },
        options: quiet,
      },
      { identifier: 'archive', buttonTitle: 'Archive', options: quiet },
    ]),
    all.setNotificationCategoryAsync('machine', [
      { identifier: 'archive', buttonTitle: 'Archive', options: quiet },
    ]),
  ]).catch(() => {})

  const answer = (response: Response) => {
    const tap = read(response)
    if (!tap) return
    // A tap on a button leaves the notification where it is, so it is put away here.
    void all.dismissNotificationAsync(response.notification.request.identifier).catch(() => {})
    onTap(tap)
  }
  all.addNotificationResponseReceivedListener(answer)
  // The app may have been started by the tap.
  const first = all.getLastNotificationResponse()
  if (first) {
    all.clearLastNotificationResponse()
    answer(first)
  }
}

/** Asks once, the way Android wants it. False when it was refused. */
export async function mayNotify() {
  const all = load()
  if (!all) return false
  try {
    const now = await all.getPermissionsAsync()
    if (now.granted) return true
    return now.canAskAgain ? (await all.requestPermissionsAsync()).granted : false
  } catch {
    return false
  }
}

/** Lets Android ask. `settings` means that it won’t ask again, `none` that there is nothing to ask. */
export async function askAndroid(): Promise<'yes' | 'no' | 'settings' | 'none'> {
  const all = load()
  if (!all) return 'none'
  try {
    const now = await all.getPermissionsAsync()
    if (now.granted) return 'yes'
    if (!now.canAskAgain) return 'settings'
    return (await all.requestPermissionsAsync()).granted ? 'yes' : 'no'
  } catch {
    return 'none'
  }
}

/** Whether they come through right now, without asking anybody. */
export async function allowed() {
  const all = load()
  if (!all) return true
  return (await all.getPermissionsAsync().catch(() => null))?.granted ?? false
}

export const openPhoneSettings = () => Linking.openSettings().catch(() => {})

/** The first one of all, right after the yes. */
export async function hello() {
  await load()
    ?.scheduleNotificationAsync({
      content: {
        title: 'Notifications are on',
        body: 'Keni only calls for important mail and codes to sign in.',
        color: BLUE,
      },
      trigger: { channelId: CHANNEL },
    })
    .catch(() => {})
}

/** Many at once make one notification. */
export async function tellMany({ title, body }: { title: string; body: string }) {
  const all = load()
  if (!all || !(await allowed())) return
  await all
    .scheduleNotificationAsync({
      content: { title, body, color: BLUE },
      trigger: { channelId: CHANNEL },
    })
    .catch(() => {})
}

/** Shows a mail, right away or after some seconds. */
export async function notify(row: ThreadRow, seconds = 0) {
  const all = load()
  if (!all || !(await mayNotify())) return false
  try {
    await all.scheduleNotificationAsync({
      content: {
        title: row.code ? `${spaced(row.code)} is your code` : row.sender,
        body: row.code ? row.sender : `${row.subject}\n${row.snippet}`,
        data: { id: row.id, code: row.code },
        categoryIdentifier: row.code ? 'code' : row.category === 'important' ? 'person' : 'machine',
        color: BLUE,
      },
      trigger: seconds
        ? {
            type: all.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds,
            channelId: CHANNEL,
          }
        : { channelId: CHANNEL },
    })
    return true
  } catch {
    return false
  }
}
