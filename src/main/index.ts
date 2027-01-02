import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  BrowserWindow,
  Menu,
  MessageChannelMain,
  Notification,
  app,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  nativeTheme,
  net,
  powerMonitor,
  protocol,
  safeStorage,
  session,
  shell,
  systemPreferences,
  utilityProcess,
  type UtilityProcess,
} from 'electron'
import { NOTHING, type MenuState } from '../shared/menu.ts'
import { isNearby } from '../shared/private.ts'
import type { Running } from '../shared/running.ts'
import type { EngineEvent } from '../shared/types.ts'
import icon from '../web/icon.png'
import { closeDesk, listenToDesk, showCard } from './desk.ts'
import { buildMenu } from './menu.ts'
import { BEFORE, bringAlong } from './move.ts'
import { print, savePdf, sheet, toPdf } from './print.ts'
import { startRunning } from './running.ts'
import { startUpdates } from './update.ts'

const DEV = app.isPackaged ? undefined : process.env.KENI_DEV_URL
const PAGE = DEV ? `${DEV.replace(/\/$/, '')}/` : 'app://keni/'
const DEMO = !app.isPackaged && process.env.KENI_DEMO
const MAC = process.platform === 'darwin'

app.setName('Keni Mail')
const home =
  (!app.isPackaged && process.env.KENI_HOME) || bringAlong(app.getPath('appData'), 'Keni Mail')
mkdirSync(home, { recursive: true })
app.setPath('userData', home)
app.setAboutPanelOptions({ applicationName: 'Keni Mail' })
if (process.platform === 'win32') app.setAppUserModelId('app.keni.mail')

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
  },
])

let engine: UtilityProcess | null = null
let window: BrowserWindow | null = null
/** Mails in a window of their own. */
const own = new Set<BrowserWindow>()
/** What the menu bar shows for each window. */
const menus = new WeakMap<BrowserWindow, MenuState>()
const pages = () => (window ? [window, ...own] : [...own])
let quitting = false
let closing: Promise<void> | null = null
let tellUpdate = () => {}
/** A click on an address somewhere, or on “Open Keni Mail” on the website after somebody has bought a key. */
const OURS = /^(mailto|keni-mail):/i
const linkIn = (args: string[]) => args.find((one) => OURS.test(one)) ?? ''
let mailto = MAC ? '' : linkIn(process.argv)
/** A notification that was clicked before the page was there. */
let toOpen: [number, string] | null = null
let pageReady = false
const QUIT = process.argv.includes('--quit')
/** Started with the computer or by an AI app, so without a window. */
let quiet = process.argv.includes('--background')
let running: ReturnType<typeof startRunning> | null = null
let signedIn = false

const background = () => (nativeTheme.shouldUseDarkColors ? '#070708' : '#f4f4f5')

function clock() {
  if (MAC && systemPreferences.getUserDefault('AppleICUForce24HourTime', 'boolean')) return '24'
  if (MAC && systemPreferences.getUserDefault('AppleICUForce12HourTime', 'boolean')) return '12'
  const format = new Intl.DateTimeFormat(app.getSystemLocale(), { hour: 'numeric' })
  return format.resolvedOptions().hour12 ? '12' : '24'
}

function openWeb(url: string) {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
}

async function answer(kind: string, value: string) {
  switch (kind) {
    case 'encrypt':
      if (DEMO) return Buffer.from(value).toString('base64')
      if (
        !safeStorage.isEncryptionAvailable() ||
        (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')
      )
        throw new Error('This computer has no keychain to keep the password in.')
      return safeStorage.encryptString(value).toString('base64')
    case 'decrypt': {
      const data = Buffer.from(value, 'base64')
      return DEMO ? data.toString() : safeStorage.decryptString(data)
    }
    case 'openExternal':
      openWeb(value)
      return ''
    case 'openPath': {
      const failed = await shell.openPath(value)
      if (failed) throw new Error(failed)
      return ''
    }
    default:
      throw new Error('Unknown request')
  }
}

function startEngine() {
  const child = utilityProcess.fork(join(__dirname, 'boot.cjs'), [], {
    serviceName: 'Keni Mail engine',
    env: {
      ...process.env,
      KENI_DEMO: DEMO || '',
      // To try the shop with Polar’s sandbox. An app somebody has installed always uses the real one.
      KENI_SHOP: app.isPackaged ? '' : (process.env.KENI_SHOP ?? ''),
      // Whoever starts it from the code has set it up themselves, and for them it is free.
      KENI_FROM_CODE: app.isPackaged ? '' : 'yes',
      KENI_LOGOS: DEMO ? (process.env.KENI_LOGOS ?? '') : '',
      KENI_DATA: join(app.getPath('userData'), 'mail'),
      KENI_CACHE: join(app.getPath('userData'), 'Prepared'),
      KENI_APP: app.isPackaged ? process.execPath.split('/Contents/MacOS/')[0] : '',
      KENI_AI_DESKTOP: join(
        app.getPath(DEMO ? 'userData' : 'appData'),
        'Claude',
        'claude_desktop_config.json',
      ),
      // The demo stays away from the settings of real apps.
      KENI_AI_BASES: JSON.stringify(
        DEMO
          ? { home: app.getPath('userData'), roaming: app.getPath('userData'), local: '' }
          : {
              home: app.getPath('home'),
              roaming: app.getPath('appData'),
              local: process.env.LOCALAPPDATA ?? '',
            },
      ),
      KENI_DOWNLOADS: app.getPath('downloads'),
    },
  })
  engine = child
  child.on(
    'message',
    (message: { ask?: string; id?: number; value?: string; event?: EngineEvent }) => {
      if (message.ask) {
        const { id } = message
        answer(message.ask, message.value ?? '').then(
          (value) => child.postMessage({ id, value }),
          (error: Error) => child.postMessage({ id, error: error.message }),
        )
      } else if (message.event) onEvent(message.event)
    },
  )
  child.on('exit', () => {
    if (engine === child) engine = null
    if (quitting) return
    pageReady = false
    void again()
  })
}

/** When the engine stopped by itself lately. */
let stops: number[] = []

/** Starts the engine once more. If it keeps stopping, the user should know. */
async function again() {
  const now = Date.now()
  stops = [...stops.filter((at) => now - at < 60_000), now]
  if (stops.length > 4) {
    const { response } = await dialog.showMessageBox({
      type: 'error',
      message: 'Keni Mail can’t start',
      detail: `It can’t open its data on this computer. The disk may be full, or the file may be damaged:\n${join(app.getPath('userData'), 'mail', 'mail.db')}\n\nYour mail is still on the server.`,
      buttons: ['Try again', 'Quit'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    })
    if (response === 1) return app.exit(0)
    stops = []
  } else if (stops.length > 1) await new Promise((done) => setTimeout(done, 500 * stops.length))
  if (quitting) return
  startEngine()
  for (const page of pages()) page.webContents.reload()
}

function onEvent(event: EngineEvent) {
  if (event.type === 'badge') {
    app.setBadgeCount(event.count)
    running?.unread(event.count)
  }
  const test = event.type === 'notify' && event.threadId === 'test'
  // An AI app waits for the user. The page is in the window, so the window has to be there.
  if (event.type === 'signins' && event.fresh && !window?.isFocused()) {
    show()
    window?.flashFrame(true)
  }
  // A window with a single mail doesn’t show what’s new.
  if (window?.isFocused() && !test) return
  if (event.type === 'notify' && event.own) {
    const { accountId, threadId, title, body, snippet } = event
    return showCard({ accountId, threadId, title, body, snippet }, event.quiet, PAGE + 'desk.html')
  }
  // The demo runs next to the real app, so its made-up apps stay quiet.
  if (!Notification.isSupported() || (DEMO && event.type !== 'notify')) return
  if (event.type === 'asks' && event.fresh) {
    const { app: name, title } = event.fresh
    const ask = new Notification({ title: `${name} is asking you`, body: title })
    ask.on('click', show)
    return ask.show()
  }
  if (event.type === 'signins' && event.fresh) {
    const note = new Notification({
      title: `${event.fresh.app} wants to use your mail`,
      body: 'Sign it in in Keni Mail.',
    })
    note.on('click', show)
    return note.show()
  }
  if (event.type !== 'notify') return
  const note = new Notification({
    title: event.title,
    ...(MAC ? { subtitle: event.body, body: event.snippet } : { body: event.body }),
    silent: event.quiet,
  })
  note.on('click', () => {
    if (test) show()
    else openMail(event.accountId, event.threadId)
  })
  note.show()
}

function openMail(accountId: number, threadId: string) {
  show()
  if (pageReady) window?.webContents.send('open-thread', accountId, threadId)
  else toOpen = [accountId, threadId]
}

function write(url: string) {
  if (!url) return
  if (pageReady) window?.webContents.send('mailto', url)
  else mailto = url
}

// Windows shows notifications under the name and logo of the Start menu entry with our app ID.
function addToStartMenu() {
  const menu = join(app.getPath('appData'), 'Microsoft/Windows/Start Menu/Programs')
  const path = join(menu, 'Keni Mail.lnk')
  rmSync(join(menu, `${BEFORE}.lnk`), { force: true })
  const entry = {
    target: process.execPath,
    args: `"${app.getAppPath()}"`,
    cwd: dirname(process.execPath),
    description: 'Keni Mail',
    icon: join(app.getAppPath(), 'assets', 'icon.ico'),
    iconIndex: 0,
    appUserModelId: 'app.keni.mail',
    toastActivatorClsid: app.toastActivatorCLSID,
  }
  try {
    const now = shell.readShortcutLink(path)
    if (
      now.target === entry.target &&
      now.args === entry.args &&
      now.icon === entry.icon &&
      now.appUserModelId === entry.appUserModelId
    )
      return
  } catch {
    // There is none yet.
  }
  shell.writeShortcutLink(path, 'create', entry)
}

function connectPage(page: BrowserWindow) {
  const { port1, port2 } = new MessageChannelMain()
  engine?.postMessage({ page: true }, [port1])
  page.webContents.postMessage('engine-port', null, [port2])
}

function show() {
  if (!window) return createWindow()
  if (window.isMinimized()) window.restore()
  if (DEMO) return window.showInactive()
  window.show()
  window.focus()
}

/** Everything the pages of this app may load. It holds for all windows. */
function guard() {
  const all = session.defaultSession
  if (!DEV)
    all.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      ({ url, resourceType }, done) =>
        done({ cancel: resourceType !== 'image' || isNearby(new URL(url).hostname) }),
    )
  const pictures = { urls: ['http://*/*', 'https://*/*'], types: ['image' as const] }
  // A sender shouldn’t learn from a picture which mail app you use.
  const browser = all
    .getUserAgent()
    .replace(/ (?!Mozilla|AppleWebKit|Chrome|Safari)[\w-]+\/[\d.]+(-[\w.]+)?/g, '')
  all.webRequest.onBeforeSendHeaders(pictures, ({ requestHeaders }, done) => {
    for (const name of Object.keys(requestHeaders))
      if (/^(origin|cookie|referer)$/i.test(name)) delete requestHeaders[name]
    requestHeaders['User-Agent'] = browser
    done({ requestHeaders })
  })
  all.webRequest.onHeadersReceived(pictures, ({ responseHeaders }, done) => {
    const headers = Object.entries(responseHeaders ?? {}).filter(
      ([name]) => !/^(access-control-|set-cookie$)/i.test(name),
    )
    done({
      responseHeaders: { ...Object.fromEntries(headers), 'Access-Control-Allow-Origin': ['*'] },
    })
  })
  all.setPermissionRequestHandler((_page, _permission, done) => done(false))
  all.setPermissionCheckHandler(() => false)
}

const VIEWER = 'chrome-extension://mhjfbmdgcfjbbpaeojofohoefgiehjai/'

// Center the 14pt buttons in the 50px row down to 32pt. Keep them in the
// corner when zooming in, and concentric with the 16pt corner at the minimum.
function trafficLightPosition(zoom: number) {
  const inset = Math.round(Math.min(25, Math.max(16, 25 * zoom)) - 7)
  return { x: inset, y: inset }
}

/** A window with the app in it. `hash` tells the page which mail it is only for. */
function makePage(
  size: { width: number; height: number; minWidth: number; minHeight: number },
  hash = '',
) {
  const page = new BrowserWindow({
    ...size,
    show: false,
    title: 'Keni Mail',
    backgroundColor: background(),
    titleBarStyle: 'hidden',
    ...(MAC
      ? { trafficLightPosition: trafficLightPosition(1) }
      : { icon: nativeImage.createFromDataURL(icon) }),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      // The viewer for PDF files.
      plugins: true,
      additionalArguments: [`--keni-mail-clock=${clock()}`],
    },
  })
  if (MAC)
    page.webContents.ipc.on('zoom-changed', () => {
      page.setWindowButtonPosition(trafficLightPosition(page.webContents.getZoomFactor()))
    })
  // Unpackaged, a Start menu shortcut with our app ID would decide the taskbar icon, so the window has its own.
  if (process.platform === 'win32' && !app.isPackaged)
    page.setAppDetails({
      appId: 'app.keni.mail.window',
      appIconPath: join(app.getAppPath(), 'assets', 'icon.ico'),
      appIconIndex: 0,
      relaunchCommand: `"${process.execPath}" "${app.getAppPath()}"`,
      relaunchDisplayName: 'Keni Mail',
    })
  page.once('ready-to-show', () => (DEMO ? page.showInactive() : page.show()))
  page.on('focus', () => setMenu(menus.get(page) ?? null))
  page.on('enter-full-screen', () => page.webContents.send('fullscreen', true))
  page.on('leave-full-screen', () => page.webContents.send('fullscreen', false))
  page.on('maximize', () => page.webContents.send('maximized', true))
  page.on('unmaximize', () => page.webContents.send('maximized', false))
  page.webContents.setWindowOpenHandler(({ url }) => {
    if (/^mailto:/i.test(url)) page.webContents.send('mailto', url)
    else openWeb(url)
    return { action: 'deny' }
  })
  page.webContents.on('will-navigate', (event) => event.preventDefault())
  page.webContents.on('will-frame-navigate', (event) => {
    // Only the preview of a PDF moves a frame: to the file, and then to the viewer.
    if (!event.isMainFrame && (event.url.startsWith('blob:') || event.url.startsWith(VIEWER)))
      return
    event.preventDefault()
  })
  page.webContents.on('will-attach-webview', (event) => event.preventDefault())
  page.webContents.on('context-menu', (_event, at) => {
    const selected = !!at.selectionText.trim()
    if (!at.isEditable && !selected) return
    page.webContents.send('text-menu', {
      x: at.x,
      y: at.y,
      words: at.dictionarySuggestions.slice(0, 4),
      editable: at.isEditable,
      selected,
    })
  })
  void page.loadURL(`${PAGE}index.html${hash}`)
  return page
}

function createWindow() {
  const page = makePage({ width: 1000, height: 648, minWidth: 680, minHeight: 440 })
  window = page
  pageReady = false
  page.on('closed', () => {
    if (window !== page) return
    window = null
    pageReady = false
    if (quitting) return
    setMenu(null)
    // Without an account there is no mail to wait for.
    if (signedIn && running?.stays()) running.closed()
    else if (!MAC) app.quit()
  })
}

function openOwn(accountId: number, threadId: string) {
  const hash = `#mail=${accountId}:${encodeURIComponent(threadId)}`
  const there = [...own].find((page) => page.webContents.getURL().endsWith(hash))
  if (there) return there.show()
  const page = makePage({ width: 760, height: 720, minWidth: 560, minHeight: 400 }, hash)
  own.add(page)
  page.on('closed', () => {
    own.delete(page)
  })
}

function closeEngine() {
  quitting = true
  closeDesk()
  for (const page of pages()) page.hide()
  const child = engine
  closing ??= !child
    ? Promise.resolve()
    : new Promise((resolve) => {
        // A mail with big files may still be on its way out.
        const limit = setTimeout(() => {
          engine = null
          child.kill()
          resolve()
        }, 60_000)
        child.once('exit', () => {
          clearTimeout(limit)
          resolve()
        })
        child.postMessage({ close: true })
      })
  return closing
}

let state: MenuState | null = null
let waiting = ''

function command(name: string) {
  const front = [...own].find((page) => page.isFocused())
  if (front) return front.webContents.send('command', name)
  show()
  if (state) window?.webContents.send('command', name)
  else waiting = name
}

function setMenu(next: MenuState | null) {
  if (!window) state = null
  if (next) signedIn = next.signedIn
  Menu.setApplicationMenu(buildMenu(next ?? NOTHING, command, show))
}

// Windows would draw some text with colored edges and some without, so it looked bold in one place
// and thin in the next, and changed whenever something moved.
if (process.platform === 'win32') app.commandLine.appendSwitch('disable-lcd-text')

if (QUIT) {
  // Tells the open copy to quit, and waits until it has.
  const again = () => (app.requestSingleInstanceLock() ? app.exit(0) : setTimeout(again, 300))
  setTimeout(() => app.exit(1), 65_000)
  again()
} else if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_event, args) => {
    if (args.includes('--quit')) return app.quit()
    if (args.includes('--background')) return
    show()
    write(linkIn(args))
  })
  app.on('activate', () => {
    if (!quiet) show()
  })
  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (!OURS.test(url)) return
    if (app.isReady()) show()
    write(url)
  })
  // Closing the window decides that, see createWindow.
  app.on('window-all-closed', () => {})
  app.on('before-quit', (event) => {
    if (!engine) return
    // Mail may still be on its way out, so asking twice doesn’t make it any faster.
    event.preventDefault()
    if (!quitting) void closeEngine().then(() => app.exit(0))
  })

  void app.whenReady().then(() => {
    guard()
    if (app.isPackaged) app.setAsDefaultProtocolClient('keni-mail')
    if (process.platform === 'win32' && !app.isPackaged && !DEMO && !DEV) addToStartMenu()
    protocol.handle('app', (request) => {
      const { host, pathname } = new URL(request.url)
      if (host === 'keni' && pathname.startsWith('/print/')) return sheet(pathname)
      const root = join(__dirname, 'web')
      const path = join(root, decodeURIComponent(pathname))
      if (host !== 'keni' || !path.startsWith(root)) return new Response('', { status: 404 })
      return net.fetch(pathToFileURL(path).toString())
    })
    ipcMain.on('page-ready', (event) => {
      const page = BrowserWindow.fromWebContents(event.sender)
      if (!page || !pages().includes(page)) return
      connectPage(page)
      page.webContents.send('fullscreen', page.isFullScreen())
      page.webContents.send('maximized', page.isMaximized())
      if (page !== window) return
      tellUpdate()
      pageReady = true
      if (mailto) page.webContents.send('mailto', mailto)
      if (toOpen) page.webContents.send('open-thread', ...toOpen)
      mailto = ''
      toOpen = null
    })
    ipcMain.on('window', (event, what: string) => {
      const page = BrowserWindow.fromWebContents(event.sender)
      if (!page || !pages().includes(page)) return
      if (what === 'min') page.minimize()
      if (what === 'max' && page.isMaximized()) page.unmaximize()
      else if (what === 'max') page.maximize()
      if (what === 'close') page.close()
      if (what === 'reload') page.webContents.reload()
    })
    ipcMain.on('theme', (_event, theme: 'system' | 'light' | 'dark') => {
      if (['system', 'light', 'dark'].includes(theme)) nativeTheme.themeSource = theme
    })
    ipcMain.on('menu', (event, next: MenuState) => {
      const page = BrowserWindow.fromWebContents(event.sender)
      if (!page || !pages().includes(page)) return
      menus.set(page, next)
      if (page.isFocused() || (page === window && !own.size)) setMenu(next)
      if (page !== window) return
      state = next
      if (waiting) window?.webContents.send('command', waiting)
      waiting = ''
    })
    ipcMain.on('edit', (event, what: string) => {
      if (what === 'undo') event.sender.undo()
      if (what === 'redo') event.sender.redo()
      if (what === 'selectAll') event.sender.selectAll()
      if (what === 'cut') event.sender.cut()
      if (what === 'copy') event.sender.copy()
      if (what === 'paste') event.sender.paste()
    })
    ipcMain.on('spell', (event, word: string) => event.sender.replaceMisspelling(String(word)))
    listenToDesk(({ accountId, threadId }) => {
      if (threadId === 'test') show()
      else openMail(accountId, threadId)
    })
    ipcMain.on('test-note', (_event, quiet: boolean, own: boolean) =>
      onEvent({
        type: 'notify',
        accountId: 0,
        threadId: 'test',
        title: 'Keni Mail',
        body: 'This is what new mail looks like',
        snippet: 'If you can read this, notifications work.',
        logo: '',
        quiet,
        own,
      }),
    )
    ipcMain.on('note-settings', () => {
      const page = MAC
        ? 'x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=app.keni.mail'
        : process.platform === 'win32'
          ? 'ms-settings:notifications'
          : ''
      if (page) void shell.openExternal(page)
    })
    ipcMain.on('open-external', (_event, url: string) => openWeb(String(url)))
    ipcMain.handle('copy', (_event, text: string) => clipboard.writeText(String(text)))
    ipcMain.handle('downloads', () => app.getPath('downloads'))
    ipcMain.on('reveal', (_event, path: string) => shell.showItemInFolder(String(path)))
    ipcMain.on('own-window', (_event, accountId: number, threadId: string) =>
      openOwn(Number(accountId), String(threadId)),
    )
    ipcMain.handle('print', async (event, html: string, title: string, what: string) => {
      const page = BrowserWindow.fromWebContents(event.sender)
      if (!page || !pages().includes(page)) return ''
      if (what === 'pdf') return savePdf(page, String(html), String(title))
      // Tests look at the PDF, because a print dialog can’t be looked at.
      if (what === 'data' && DEMO) return (await toPdf(String(html))).toString('base64')
      await print(String(html))
      return ''
    })
    ipcMain.handle('pick-files', async (event) => {
      const page = BrowserWindow.fromWebContents(event.sender)
      if (!page) return []
      const picked = await dialog.showOpenDialog(page, {
        properties: ['openFile', 'multiSelections'],
      })
      return picked.canceled ? [] : picked.filePaths
    })
    nativeTheme.on('updated', () => {
      for (const page of pages()) page.setBackgroundColor(background())
    })
    powerMonitor.on('resume', () => engine?.postMessage({ sync: 'again' }))
    ipcMain.handle('running', () => running?.now())
    ipcMain.handle('set-running', async (_event, patch: Partial<Running>) => {
      await running?.change(patch)
      return running?.now()
    })
    setMenu(null)
    startEngine()
    running = startRunning({
      icon,
      demo: !!DEMO,
      show,
      command,
      sync: () => engine?.postMessage({ sync: 'now' }),
    })
    if (MAC && app.getLoginItemSettings().wasOpenedAtLogin) quiet = true
    tellUpdate = startUpdates({
      demo: !!DEMO,
      tell: (update) => window?.webContents.send('update', update),
      close: closeEngine,
    })
    if (!quiet) return createWindow()
    setTimeout(() => (quiet = false), 3000)
  })
}
