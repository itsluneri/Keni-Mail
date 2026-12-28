import { execFile } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Menu, Notification, Tray, app, nativeImage, shell } from 'electron'
import type { Running } from '../shared/running.ts'

const MAC = process.platform === 'darwin'
const WINDOWS = process.platform === 'win32'
const run = promisify(execFile)

type Deps = {
  icon: string
  demo: boolean
  show(): void
  command(name: string): void
  sync(): void
}

type Kept = { stay: boolean; told: boolean }

/** The tray icon, starting with the computer, and being the app for email links. */
export function startRunning({ icon, demo, show, command, sync }: Deps) {
  const file = join(app.getPath('userData'), 'running.json')
  // The demo sits next to the real app and goes away when its window is closed.
  let kept: Kept = { stay: !demo, told: demo }
  try {
    kept = { ...kept, ...(JSON.parse(readFileSync(file, 'utf8')) as Partial<Kept>) }
  } catch {
    // Nothing was changed yet.
  }
  const keep = (patch: Partial<Kept>) => {
    kept = { ...kept, ...patch }
    try {
      writeFileSync(file, JSON.stringify(kept))
    } catch {
      // It still holds until Keni Mail quits.
    }
  }

  // From source, Electron needs to be told which app to start.
  const extra = app.isPackaged ? [] : [app.getAppPath()]
  const login = {
    path: process.execPath,
    args: [...extra.map((one) => `"${one}"`), '--background'],
  }
  const starts = () =>
    MAC
      ? app.getLoginItemSettings().openAtLogin
      : WINDOWS
        ? app.getLoginItemSettings(login).openAtLogin
        : null

  function linked() {
    if (MAC) return app.isDefaultProtocolClient('mailto')
    if (!WINDOWS) return null
    return app.getApplicationNameForProtocol('mailto:').startsWith('Keni Mail')
  }

  /** Windows lets only the user pick the app, and only among those that signed up here. */
  async function signUp() {
    const open = [process.execPath, ...extra].map((one) => `"${one}"`).join(' ')
    const type = 'HKCU\\Software\\Classes\\KeniMail.mailto'
    const mine = 'HKCU\\Software\\Clients\\Mail\\Keni Mail\\Capabilities'
    const entries: [key: string, name: string, value: string][] = [
      [type, '', 'Email link'],
      [type, 'URL Protocol', ''],
      [`${type}\\Application`, 'ApplicationName', 'Keni Mail'],
      [`${type}\\DefaultIcon`, '', `${process.execPath},0`],
      [`${type}\\shell\\open\\command`, '', `${open} "%1"`],
      [mine, 'ApplicationName', 'Keni Mail'],
      [mine, 'ApplicationDescription', 'All your email accounts in one app'],
      [mine, 'ApplicationIcon', `${process.execPath},0`],
      [`${mine}\\URLAssociations`, 'mailto', 'KeniMail.mailto'],
      [
        'HKCU\\Software\\RegisteredApplications',
        'Keni Mail',
        'Software\\Clients\\Mail\\Keni Mail\\Capabilities',
      ],
    ]
    const reg = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'reg.exe')
    for (const [key, name, value] of entries)
      await run(reg, [
        'add',
        key,
        ...(name ? ['/v', name] : ['/ve']),
        '/t',
        'REG_SZ',
        '/d',
        value,
        '/f',
      ])
    await shell.openExternal('ms-settings:defaultapps?registeredAppUser=Keni%20Mail')
  }

  let tray: Tray | null = null
  let unread = 0
  const hover = () =>
    tray?.setToolTip(unread ? `Keni Mail, ${unread} unread in Important` : 'Keni Mail')

  function look() {
    const whole = nativeImage.createFromDataURL(icon)
    const image = nativeImage.createEmpty()
    for (const scaleFactor of [1, 1.25, 1.5, 2, 3]) {
      const size = Math.round(16 * scaleFactor)
      image.addRepresentation({
        scaleFactor,
        width: size,
        height: size,
        buffer: whole.resize({ width: size, height: size, quality: 'best' }).toPNG(),
      })
    }
    return image
  }

  function place() {
    // A Mac keeps apps open by itself and shows them in the Dock.
    if (MAC) return
    if (!kept.stay) {
      tray?.destroy()
      tray = null
      return
    }
    if (tray) return
    tray = new Tray(look())
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open Keni Mail', click: show },
        { label: 'New message', click: () => command('compose') },
        { label: 'Check for mail', click: sync },
        { type: 'separator' },
        { label: 'Quit', click: () => app.quit() },
      ]),
    )
    tray.on('click', show)
    hover()
  }
  place()

  return {
    stays: () => MAC || kept.stay,
    unread(count: number) {
      unread = count
      hover()
    },
    now: (): Running => ({ stay: MAC ? null : kept.stay, start: starts(), mail: linked() }),
    async change(patch: Partial<Running>) {
      if (typeof patch.stay === 'boolean') {
        keep({ stay: patch.stay })
        place()
      }
      // The demo must not change anything on the computer it runs on.
      if (demo) return
      if (typeof patch.start === 'boolean')
        app.setLoginItemSettings({ openAtLogin: patch.start, ...(WINDOWS ? login : {}) })
      if (patch.mail && MAC) app.setAsDefaultProtocolClient('mailto')
      if (patch.mail && WINDOWS) await signUp()
    },
    /** Closing the window for the first time, so nobody wonders where the mail comes from. */
    closed() {
      if (MAC || kept.told || !Notification.isSupported()) return
      keep({ told: true })
      const note = new Notification({
        title: 'Keni Mail is still running',
        body: 'You keep getting notifications. To quit, right-click the icon next to the clock.',
        silent: true,
      })
      note.on('click', show)
      note.show()
    },
  }
}
