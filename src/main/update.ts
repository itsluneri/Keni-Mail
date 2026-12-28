import { app, ipcMain, shell } from 'electron'
import type { AppUpdater } from 'electron-updater'
import { NO_UPDATE, plainNotes, type Update } from '../shared/update.ts'

const DOWNLOADS = 'https://github.com/itsluneri/Keni-Mail-Downloads/releases/latest'
const EVERY = 4 * 3_600_000
const MAC = process.platform === 'darwin'

type Deps = {
  demo: boolean
  tell(update: Update): void
  close(): Promise<void>
}

export function startUpdates({ demo, tell, close }: Deps) {
  // Only for trying updates out with a server on this computer.
  const feed = app.isPackaged ? '' : (process.env.KENI_UPDATES ?? '')
  const real = app.isPackaged || !!feed
  let asked = false
  let now: Update = {
    ...NO_UPDATE,
    current: app.getVersion(),
    state: real || demo ? 'idle' : 'off',
  }
  const put = (next: Partial<Update>) => {
    now = { ...now, ...next }
    tell(now)
  }
  const busy = () => ['checking', 'loading', 'ready', 'off'].includes(now.state)

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
  async function pretend() {
    if (asked) put({ state: 'checking' })
    await wait(700)
    for (let percent = 0; percent < 100; percent += 4) {
      put({ state: 'loading', next: '0.2.0', percent })
      await wait(60)
    }
    put({
      state: 'ready',
      percent: 100,
      notes: 'Notifications for each category\nUnsubscribe with one click\nSmaller window buttons',
    })
  }

  /** Looking for updates can wait, so what does it is only loaded for the first look. */
  let loading: Promise<AppUpdater> | null = null
  const updater = () => (loading ??= load())
  async function load() {
    const { autoUpdater } = await import('electron-updater')
    if (feed) {
      autoUpdater.forceDevUpdateConfig = true
      autoUpdater.setFeedURL({ provider: 'generic', url: feed })
    }
    autoUpdater.logger = null
    // macOS only installs updates of apps signed with an Apple developer ID.
    autoUpdater.autoDownload = !MAC
    autoUpdater.autoInstallOnAppQuit = !MAC
    autoUpdater.on('update-not-available', () => put({ state: 'latest' }))
    autoUpdater.on('update-available', (info) =>
      put({
        state: MAC ? 'manual' : 'loading',
        next: info.version,
        notes: plainNotes(info.releaseNotes),
        percent: 0,
      }),
    )
    autoUpdater.on('download-progress', ({ percent }) => {
      if (Math.floor(percent) !== now.percent) put({ percent: Math.floor(percent) })
    })
    autoUpdater.on('update-downloaded', () => put({ state: 'ready', percent: 100 }))
    autoUpdater.on('error', () => put({ state: asked ? 'failed' : 'idle' }))
    return autoUpdater
  }

  async function check(byHand: boolean) {
    if (busy()) return
    asked = byHand
    if (demo) return pretend()
    if (asked) put({ state: 'checking' })
    try {
      const found = await (await updater()).checkForUpdates()
      await found?.downloadPromise
    } catch {
      // The error event has already told the page.
    }
  }

  ipcMain.on('update-check', () => void check(true))
  ipcMain.on('update-install', () => {
    if (now.state === 'manual') return void shell.openExternal(DOWNLOADS)
    if (now.state !== 'ready') return
    if (demo) return put({ state: 'latest', next: '' })
    void close().then(async () => {
      ;(await updater()).quitAndInstall(true, true)
      // The installer didn't start, so the old version opens again.
      setTimeout(() => {
        app.relaunch()
        app.exit(0)
      }, 5000)
    })
  })
  if (real || demo) {
    setTimeout(() => void check(false), demo ? 3000 : 10_000)
    setInterval(() => void check(false), EVERY)
  }
  return () => tell(now)
}
