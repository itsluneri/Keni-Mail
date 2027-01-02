import AsyncStorage from '@react-native-async-storage/async-storage'
import { AppState } from 'react-native'
import { computer, keepComputer, type Computer } from './computer.ts'
import { updates as device } from './phone'
import { get, say, set } from './store.ts'
import { BLANK, makeUpdater, type Memory } from './update.ts'

const KEY = 'keni.update'
/** A computer that is being worked on has something new any minute. */
const OFTEN = 30_000
const DAY = 24 * 3_600_000
/** Whoever was sent to Android’s page comes back within this. */
const SOON = 10 * 60_000

const memory = async (): Promise<Memory> => {
  try {
    return { ...BLANK, ...(JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Memory) }
  } catch {
    return BLANK
  }
}
const keep = (next: Memory) => AsyncStorage.setItem(KEY, JSON.stringify(next))

const updater = device && makeUpdater({ device, memory, keep, tell: (update) => set({ update }) })

/** Looks for a new version, and gets it when that costs nothing. */
export const lookForUpdate = async (byHand = false) => {
  await updater?.look(byHand).catch(() => {})
}

/** Gets it although it may cost something. */
export async function loadUpdate() {
  await updater?.load().catch(() => {})
  if (get().update.state === 'ready') set({ sheet: { kind: 'update' } })
}

/** Shows it once a day at most, and never in the middle of something. */
async function offer() {
  const { update, sheet, open, sub, writing, looking, settingsOpen, settings, accounts } = get()
  if (update.state !== 'ready' || AppState.currentState !== 'active') return
  if (sheet || open || sub || writing || looking || settingsOpen) return
  // Our question about notifications comes first.
  if (accounts.length && !settings.asked && settings.notify !== 'none') return
  const kept = await memory()
  if (kept.told === kept.news?.code && Math.abs(Date.now() - kept.offered) < DAY) return
  await keep({ ...kept, told: kept.news?.code ?? 0, offered: Date.now() })
  set({ sheet: { kind: 'update' } })
}

/** Puts it in. Android has to be asked first whether Keni may do that, once. */
export async function installUpdate() {
  if (!device || !updater) return
  if (!(await device.may())) {
    await keep({ ...(await memory()), asked: Date.now() })
    return device.ask()
  }
  set({ sheet: null })
  const news = await updater.take()
  if (!news) return say('That didn’t work. Load it once more')
  // When it works, the app is closed here.
  const how = await device.install(news)
  if (how === 'failed') say('Your phone didn’t take the update')
}

/** Goes on where somebody was sent to Android’s page. */
async function back() {
  if (!device) return false
  const kept = await memory()
  if (!kept.asked) return false
  await keep({ ...kept, asked: 0 })
  if (Math.abs(Date.now() - kept.asked) > SOON || !(await device.may())) return false
  await installUpdate()
  return true
}

/** New versions come from this computer too from now on, whenever it is in the same wifi. */
export async function connectComputer(at: Computer) {
  await keepComputer(at)
  set({ sheet: null, computer: at })
  const there = await device?.near().catch(() => null)
  say(there ? 'Connected to your computer' : 'Saved, but it doesn’t answer right now')
  await lookForUpdate()
  await offer()
}
export async function leaveComputer() {
  await keepComputer(null)
  set({ sheet: null, computer: null })
  say('Keni doesn’t look there anymore')
}

/** While the app is open. In the background the look for new mail takes it along. */
export function startUpdates() {
  if (!updater) return
  void computer().then((at) => set({ computer: at }))
  const go = async () => {
    if (await back()) return
    await lookForUpdate()
    await offer()
  }
  setTimeout(() => void go().catch(() => {}), 2500)
  AppState.addEventListener('change', (now) => {
    if (now === 'active') setTimeout(() => void go().catch(() => {}), 600)
  })
  setInterval(() => {
    if (AppState.currentState !== 'active') return
    void computer()
      .then((at) => (at ? go() : undefined))
      .catch(() => {})
  }, OFTEN)
}
