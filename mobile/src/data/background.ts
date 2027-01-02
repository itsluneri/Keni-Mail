import { Platform } from 'react-native'
import { phone } from './phone'
import { source } from './store.ts'
import { lookForUpdate } from './updates.ts'

const NAME = 'keni.mail.look'
/** Android doesn’t allow less. It picks the moment itself, often a bit later. */
const MINUTES = 15
/** So long the phone lets us work in the background, with some room. */
const MOST = 25_000
/** Android stops it after ten minutes. A new version of the app is big. */
const MOST_UPDATE = 6 * 60_000
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

type Tasks = typeof import('expo-task-manager')
type Background = typeof import('expo-background-task')

/**
 * Looks for new mail while the app is closed. The phone asks the providers itself, there is no server of
 * ours that could tell it, so this is a few minutes late sometimes.
 */
export function lookInBackground() {
  if (!phone || Platform.OS === 'web') return
  try {
    const tasks = require('expo-task-manager') as Tasks
    const background = require('expo-background-task') as Background
    if (!tasks.isTaskDefined(NAME))
      tasks.defineTask(NAME, async () => {
        try {
          await Promise.race([source.sync(0), wait(MOST)])
          await Promise.race([lookForUpdate(), wait(MOST_UPDATE)])
          return background.BackgroundTaskResult.Success
        } catch {
          return background.BackgroundTaskResult.Failed
        }
      })
    void background.registerTaskAsync(NAME, { minimumInterval: MINUTES }).catch(() => {})
  } catch {
    // Then new mail comes when the app is opened.
  }
}
