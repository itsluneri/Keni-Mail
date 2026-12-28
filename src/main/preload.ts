import { contextBridge, ipcRenderer, webFrame, webUtils } from 'electron'
import type { MenuState } from '../shared/menu.ts'
import type { Running } from '../shared/running.ts'
import type { Update } from '../shared/update.ts'
import type { DeskCard } from './desk.ts'

if (process.platform === 'darwin') {
  let zoom = 0
  const updateZoom = () => {
    const next = webFrame.getZoomFactor()
    if (zoom === next) return
    zoom = next
    document.documentElement.style.setProperty('--zoom', String(zoom))
    ipcRenderer.send('zoom-changed')
  }
  window.addEventListener('DOMContentLoaded', updateZoom)
  window.addEventListener('resize', updateZoom)
}

ipcRenderer.on('engine-port', (event) => {
  window.postMessage('engine-port', '*', event.ports as unknown as Transferable[])
})

const on =
  <Args extends unknown[]>(channel: string) =>
  (listener: (...args: Args) => void) => {
    const run = (_event: unknown, ...args: unknown[]) => listener(...(args as Args))
    ipcRenderer.on(channel, run)
    return () => {
      ipcRenderer.off(channel, run)
    }
  }

export type TextMenu = {
  x: number
  y: number
  words: string[]
  editable: boolean
  selected: boolean
}

const bridge = {
  platform: process.platform,
  twelveHour: process.argv.includes('--keni-mail-clock=12'),
  ready: () => ipcRenderer.send('page-ready'),
  setTheme: (theme: 'system' | 'light' | 'dark') => ipcRenderer.send('theme', theme),
  setMenu: (state: MenuState) => ipcRenderer.send('menu', state),
  windowDo: (what: 'min' | 'max' | 'close' | 'reload') => ipcRenderer.send('window', what),
  checkUpdate: () => ipcRenderer.send('update-check'),
  installUpdate: () => ipcRenderer.send('update-install'),
  edit: (what: 'undo' | 'redo' | 'selectAll' | 'cut' | 'copy' | 'paste') =>
    ipcRenderer.send('edit', what),
  testNote: (quiet: boolean, own: boolean) => ipcRenderer.send('test-note', quiet, own),
  deskReady: () => ipcRenderer.send('desk-ready'),
  deskSize: (height: number) => ipcRenderer.send('desk-size', height),
  deskOpen: (card: DeskCard) => ipcRenderer.send('desk-open', card),
  onDeskCard: on<[DeskCard]>('desk-card'),
  noteSettings: () => ipcRenderer.send('note-settings'),
  spell: (word: string) => ipcRenderer.send('spell', word),
  openExternal: (url: string) => ipcRenderer.send('open-external', url),
  ownWindow: (accountId: number, threadId: string) =>
    ipcRenderer.send('own-window', accountId, threadId),
  /** Returns where a PDF was saved, or nothing. */
  print: (html: string, title: string, what: 'print' | 'pdf') =>
    ipcRenderer.invoke('print', html, title, what) as Promise<string>,
  running: () => ipcRenderer.invoke('running') as Promise<Running>,
  setRunning: (patch: Partial<Running>) =>
    ipcRenderer.invoke('set-running', patch) as Promise<Running>,
  copy: (text: string) => ipcRenderer.invoke('copy', text) as Promise<void>,
  downloads: () => ipcRenderer.invoke('downloads') as Promise<string>,
  reveal: (path: string) => ipcRenderer.send('reveal', path),
  pickFiles: () => ipcRenderer.invoke('pick-files') as Promise<string[]>,
  pathOf: (file: File) => webUtils.getPathForFile(file),
  onCommand: on<[string]>('command'),
  onMailto: on<[string]>('mailto'),
  onTextMenu: on<[TextMenu]>('text-menu'),
  onOpenThread: on<[number, string]>('open-thread'),
  onFullscreen: on<[boolean]>('fullscreen'),
  onMaximized: on<[boolean]>('maximized'),
  onUpdate: on<[Update]>('update'),
}

export type Bridge = typeof bridge

contextBridge.exposeInMainWorld('keni', bridge)
