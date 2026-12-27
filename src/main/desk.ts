import { join } from 'node:path'
import { BrowserWindow, ipcMain, screen, shell } from 'electron'

export type DeskCard = {
  accountId: number
  threadId: string
  title: string
  body: string
  snippet: string
}

const WIDE = 388
const MAC = process.platform === 'darwin'

let desk: BrowserWindow | null = null
let ready = false
let waiting: DeskCard[] = []
let open: (card: DeskCard) => void = () => {}

const mine = (event: { sender: unknown }) => !!desk && event.sender === desk.webContents

function place(height: number) {
  if (!desk) return
  if (!height) return desk.hide()
  const { x, y, width, height: room } = screen.getPrimaryDisplay().workArea
  desk.setBounds({ x: x + width - WIDE, y, width: WIDE, height: Math.min(room, Math.ceil(height)) })
  if (!desk.isVisible()) desk.showInactive()
}

function make(page: string) {
  desk = new BrowserWindow({
    width: WIDE,
    height: 10,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    ...(MAC ? { type: 'panel', hiddenInMissionControl: true } : {}),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  desk.setAlwaysOnTop(true, 'status')
  desk.setContentProtection(true)
  if (MAC)
    desk.setVisibleOnAllWorkspaces(true, {
      visibleOnFullScreen: true,
      skipTransformProcessType: true,
    })
  desk.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  desk.webContents.on('will-navigate', (event) => event.preventDefault())
  desk.on('closed', () => {
    desk = null
    ready = false
  })
  void desk.loadURL(page)
}

export function listenToDesk(run: (card: DeskCard) => void) {
  open = run
  ipcMain.on('desk-ready', (event) => {
    if (!mine(event)) return
    ready = true
    for (const card of waiting) desk?.webContents.send('desk-card', card)
    waiting = []
  })
  ipcMain.on('desk-size', (event, height: number) => {
    if (mine(event)) place(Math.max(0, Number(height) || 0))
  })
  ipcMain.on('desk-open', (event, card: DeskCard) => {
    if (mine(event)) open(card)
  })
}

export function showCard(card: DeskCard, quiet: boolean, page: string) {
  if (!desk) make(page)
  if (ready) desk?.webContents.send('desk-card', card)
  else waiting.push(card)
  if (!quiet) shell.beep()
}

export const closeDesk = () => desk?.destroy()
