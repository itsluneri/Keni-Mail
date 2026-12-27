import { join } from 'node:path'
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
  nativeTheme,
  net,
  protocol,
  powerMonitor,
  safeStorage,
  shell,
  systemPreferences,
  utilityProcess,
  type UtilityProcess,
} from 'electron'
import { NOTHING, type MenuState } from '../shared/menu.ts'
import { isNearby } from '../shared/private.ts'
import type { EngineEvent } from '../shared/types.ts'
import { closeDesk, listenToDesk, showCard } from './desk.ts'
import { buildMenu } from './menu.ts'

const DEV = app.isPackaged ? undefined : process.env.LUNMAIL_DEV_URL
const PAGE = DEV ? `${DEV.replace(/\/$/, '')}/` : 'app://lunmail/'
const DEMO = !app.isPackaged && process.env.LUNMAIL_DEMO
const MAC = process.platform === 'darwin'

if (process.env.LUNMAIL_HOME && !app.isPackaged) app.setPath('userData', process.env.LUNMAIL_HOME)
app.setName('Lunmail')
app.setAboutPanelOptions({ applicationName: 'Mono Mail' })

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

let engine: UtilityProcess | null = null
let window: BrowserWindow | null = null
let quitting = false
let mailto = ''
let quiet = MAC && process.argv.includes('--background')

const background = () => (nativeTheme.shouldUseDarkColors ? '#090909' : '#eceef1')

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
  const child = utilityProcess.fork(join(__dirname, 'engine.cjs'), [], {
    serviceName: 'Mono Mail engine',
    env: {
      ...process.env,
      LUNMAIL_DEMO: DEMO || '',
      LUNMAIL_LOGOS: DEMO ? (process.env.LUNMAIL_LOGOS ?? '') : '',
      LUNMAIL_DATA: join(app.getPath('userData'), 'mail'),
      LUNMAIL_APP: app.isPackaged && MAC ? process.execPath.split('/Contents/MacOS/')[0] : '',
      LUNMAIL_AI_DESKTOP: join(
        app.getPath(app.isPackaged ? 'appData' : 'userData'),
        'Claude',
        'claude_desktop_config.json',
      ),
      LUNMAIL_DOWNLOADS: app.getPath('downloads'),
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
    startEngine()
    window?.webContents.reload()
  })
}

function onEvent(event: EngineEvent) {
  if (event.type === 'badge') app.setBadgeCount(event.count)
  const test = event.type === 'notify' && event.threadId === 'test'
  if (window?.isFocused() && !test) return
  if (event.type === 'notify' && event.own) {
    const { accountId, threadId, title, body, snippet } = event
    return showCard({ accountId, threadId, title, body, snippet }, event.quiet, PAGE + 'desk.html')
  }
  if (!Notification.isSupported()) return
  if (event.type === 'asks' && event.fresh) {
    const { app: name, title } = event.fresh
    const ask = new Notification({ title: `${name} is asking you`, body: title })
    ask.on('click', show)
    return ask.show()
  }
  if (event.type !== 'notify') return
  const note = new Notification({
    title: event.title,
    ...(MAC ? { subtitle: event.body, body: event.snippet } : { body: event.body }),
    silent: event.quiet,
  })
  note.on('click', () => {
    show()
    if (!test) window?.webContents.send('open-thread', event.accountId, event.threadId)
  })
  note.show()
}

function connectPage(page: BrowserWindow) {
  const { port1, port2 } = new MessageChannelMain()
  engine?.postMessage({ page: true }, [port1])
  page.webContents.postMessage('engine-port', null, [port2])
}

function show() {
  if (!window) return createWindow()
  if (window.isMinimized()) window.restore()
  window.show()
  window.focus()
}

function createWindow() {
  const page = new BrowserWindow({
    width: 1000,
    height: 648,
    minWidth: 680,
    minHeight: 440,
    show: false,
    title: 'Mono Mail',
    backgroundColor: background(),
    titleBarStyle: 'hidden',
    ...(MAC
      ? { trafficLightPosition: { x: 19, y: 19 } }
      : { titleBarOverlay: { color: '#00000000', symbolColor: '#808080', height: 52 } }),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
      additionalArguments: [`--lunmail-clock=${clock()}`],
    },
  })
  window = page
  page.once('ready-to-show', () => (DEMO ? page.showInactive() : page.show()))
  page.on('closed', () => {
    if (!MAC) closeDesk()
    if (window !== page) return
    window = null
    if (!quitting) setMenu(null)
  })
  page.on('enter-full-screen', () => page.webContents.send('fullscreen', true))
  page.on('leave-full-screen', () => page.webContents.send('fullscreen', false))
  page.webContents.setWindowOpenHandler(({ url }) => {
    if (/^mailto:/i.test(url)) page.webContents.send('mailto', url)
    else openWeb(url)
    return { action: 'deny' }
  })
  page.webContents.on('will-navigate', (event) => event.preventDefault())
  page.webContents.on('will-frame-navigate', (event) => event.preventDefault())
  page.webContents.on('will-attach-webview', (event) => event.preventDefault())
  if (!DEV)
    page.webContents.session.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      ({ url, resourceType }, done) =>
        done({ cancel: resourceType !== 'image' || isNearby(new URL(url).hostname) }),
    )
  const pictures = { urls: ['http://*/*', 'https://*/*'], types: ['image' as const] }
  page.webContents.session.webRequest.onBeforeSendHeaders(pictures, ({ requestHeaders }, done) => {
    delete requestHeaders['Origin']
    done({ requestHeaders })
  })
  page.webContents.session.webRequest.onHeadersReceived(pictures, ({ responseHeaders }, done) => {
    const headers = Object.entries(responseHeaders ?? {}).filter(
      ([name]) => !/^access-control-/i.test(name),
    )
    done({
      responseHeaders: { ...Object.fromEntries(headers), 'Access-Control-Allow-Origin': ['*'] },
    })
  })
  page.webContents.session.setPermissionRequestHandler((_page, _permission, done) => done(false))
  page.webContents.session.setPermissionCheckHandler(() => false)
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
  void page.loadURL(`${PAGE}index.html`)
}

let state: MenuState | null = null
let waiting = ''

function command(name: string) {
  show()
  if (state) window?.webContents.send('command', name)
  else waiting = name
}

function setMenu(next: MenuState | null) {
  state = next
  Menu.setApplicationMenu(buildMenu(next ?? NOTHING, command, show))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_event, args) => {
    if (!args.includes('--background')) show()
  })
  app.on('activate', () => {
    if (!quiet) show()
  })
  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (!/^mailto:/i.test(url)) return
    if (window) {
      show()
      window.webContents.send('mailto', url)
    } else mailto = url
  })
  app.on('window-all-closed', () => {
    if (!MAC) app.quit()
  })
  app.on('before-quit', (event) => {
    if (!engine || quitting) return
    event.preventDefault()
    quitting = true
    const limit = setTimeout(() => app.exit(0), 10_000)
    engine.once('exit', () => {
      clearTimeout(limit)
      app.exit(0)
    })
    window?.hide()
    engine.postMessage({ close: true })
  })

  void app.whenReady().then(() => {
    protocol.handle('app', (request) => {
      const { host, pathname } = new URL(request.url)
      const root = join(__dirname, 'web')
      const path = join(root, decodeURIComponent(pathname))
      if (host !== 'lunmail' || !path.startsWith(root)) return new Response('', { status: 404 })
      return net.fetch(pathToFileURL(path).toString())
    })
    ipcMain.on('page-ready', (event) => {
      const page = BrowserWindow.fromWebContents(event.sender)
      if (!page || page !== window) return
      connectPage(page)
      page.webContents.send('fullscreen', page.isFullScreen())
      if (mailto) page.webContents.send('mailto', mailto)
      mailto = ''
    })
    ipcMain.on('theme', (_event, theme: 'system' | 'light' | 'dark') => {
      if (['system', 'light', 'dark'].includes(theme)) nativeTheme.themeSource = theme
    })
    ipcMain.on('menu', (_event, next: MenuState) => {
      setMenu(next)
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
      show()
      if (threadId !== 'test') window?.webContents.send('open-thread', accountId, threadId)
    })
    ipcMain.on('test-note', (_event, quiet: boolean, own: boolean) =>
      onEvent({
        type: 'notify',
        accountId: 0,
        threadId: 'test',
        title: 'Mono Mail',
        body: 'This is what new mail looks like',
        snippet: 'If you can read this, notifications work.',
        logo: '',
        quiet,
        own,
      }),
    )
    ipcMain.on('note-settings', () => {
      const page = MAC
        ? 'x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=dev.lunmail.app'
        : process.platform === 'win32'
          ? 'ms-settings:notifications'
          : ''
      if (page) void shell.openExternal(page)
    })
    ipcMain.on('open-external', (_event, url: string) => openWeb(String(url)))
    ipcMain.handle('copy', (_event, text: string) => clipboard.writeText(String(text)))
    ipcMain.handle('downloads', () => app.getPath('downloads'))
    ipcMain.on('reveal', (_event, path: string) => shell.showItemInFolder(String(path)))
    ipcMain.handle('pick-files', async () => {
      if (!window) return []
      const picked = await dialog.showOpenDialog(window, {
        properties: ['openFile', 'multiSelections'],
      })
      return picked.canceled ? [] : picked.filePaths
    })
    nativeTheme.on('updated', () => window?.setBackgroundColor(background()))
    powerMonitor.on('resume', () => window?.webContents.send('command', 'resume'))
    setMenu(null)
    startEngine()
    if (!quiet) return createWindow()
    setTimeout(() => (quiet = false), 3000)
  })
}
