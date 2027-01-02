import { Platform } from 'react-native'
import { phone } from './phone'
import { source } from './store.ts'

const NAME = 'keni.mail.look'
/** Android doesn’t allow less. It picks the moment itself, often a bit later. */
const MINUTES = 15
/** So long the phone lets us work in the background, with some room. */
const MOST = 25_000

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
          await Promise.race([source.sync(0), new Promise((done) => setTimeout(done, MOST))])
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
