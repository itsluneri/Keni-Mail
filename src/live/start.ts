import '@fontsource-variable/inter/opsz.css'
// First, like on the design page. What comes later can change what is in here.
import '../../design/shape.css'
import '../../design/new.css'
import { desk, openSettings, ui } from '../../design/desk.ts'
import { gate } from '../../design/gate.tsx'
import type { Deed } from '../../design/keymap.ts'
import { start } from '../../design/new.tsx'
import { settings } from '../../design/settings.ts'
import { mind, setSource } from '../../design/source.ts'
import { NOTHING } from '../shared/menu.ts'
import { keyIn, SHOP, timeLeft } from '../shared/shop.ts'
import { alone, bridge, engine } from '../web/engine.ts'
import { first, hear, live, mailto, openThread, warm } from './live.ts'
import {
  known,
  loadAccounts,
  loadLabels,
  loadLicense,
  loadRules,
  loadRunning,
  loadSettings,
  loadTemplates,
  showMind,
  tie,
} from './tie.ts'

/** Starts the app with the new look: first what the first picture needs, then the page, then everything else. */

const root = document.documentElement
root.dataset['os'] = bridge.platform
addEventListener('dragover', (event) => event.preventDefault())
addEventListener('drop', (event) => event.preventDefault())

setSource(live)
// Nobody has looked for it yet.
mind.save({ state: 'looking' })
bridge.setTheme('light')

/** What the menu of the system calls its lines, and what does the same here. */
const COMMANDS: Record<string, Deed> = {
  reply: 'reply',
  'reply-all': 'everyone',
  forward: 'forward',
  read: 'unread',
  star: 'star',
  snooze: 'snooze',
  archive: 'archive',
  trash: 'trash',
  junk: 'spam',
  move: 'move',
  print: 'print',
  pdf: 'print',
  undo: 'undo',
}
function command(name: string) {
  const writing = document.activeElement?.closest('input, textarea, [contenteditable]')
  if (name === 'compose') return desk.write('new')
  if (name === 'sync') return desk.sync()
  if (name === 'settings') return openSettings()
  if (name === 'shortcuts') return openSettings('keys')
  if (name === 'add-account') return ui.save({ panel: { name: 'add' } })
  if (name === 'select-all' && writing) return bridge.edit('selectAll')
  if ((name === 'undo' || name === 'redo') && writing) return bridge.edit(name)
  const deed = COMMANDS[name]
  if (deed) desk.does(deed)
}

const fails = (error: Error) => desk.say?.({ text: error.message, icon: 'help', stay: 7000 })

/** Everything that isn't needed for the first picture. */
async function later() {
  await Promise.all([
    loadRules(),
    loadTemplates(),
    loadRunning(),
    engine.asks().then((asks) => gate.save({ asks })),
    engine.signIns().then((signIns) => gate.save({ signIns })),
    engine.editing(''),
  ])
  await warm(['Important', 'News', 'Notifications', 'Other', 'Sent'])
  // The AI is only read into memory for those who use it.
  if (settings.get().ai) showMind(await engine.local())
}

/** Without this the app would close with its window, as it does for somebody without an account. */
const signedIn = () => bridge.setMenu({ ...NOTHING, signedIn: known.accounts.length > 0 })

async function begin() {
  tie(fails)
  hear()
  await Promise.all([loadSettings(), loadAccounts(), loadLicense()])
  // Without a license the engine only says this much.
  let shut = !!gate.get().locked
  if (!shut) await loadLabels()
  if (alone) {
    ui.save({ welcome: false })
    if (!(await live.ready(alone.threadId))) return bridge.windowDo('close')
    return start(alone.threadId)
  }
  ui.save({ welcome: !known.accounts.length })
  if (!shut) await first('All', 'newest')
  if (ui.get().welcome) await import('../../design/welcome.tsx')
  start()
  signedIn()
  let was = known.accounts.length
  settings.listen(() => {
    if (was === known.accounts.length) return
    was = known.accounts.length
    signedIn()
  })
  bridge.onOpenThread((_account, thread) => thread && openThread(thread))
  bridge.onMailto((link) => {
    const key = keyIn(link)
    if (!key) return mailto(link)
    if (settings.get().license)
      return desk.say({ text: 'This computer has a license already', icon: 'license' })
    gate.save({ key })
    if (!gate.get().locked) openSettings('general', 'license')
  })
  bridge.onCommand(command)
  bridge.onTextMenu(({ x, y, words, editable, selected }) =>
    gate.save({ text: { at: { left: x, top: y }, words, editable, selected } }),
  )
  bridge.onUpdate(({ state, next }) => {
    if (state !== 'ready') return
    desk.say({
      text: `Keni Mail ${next} is ready`,
      icon: 'gift',
      stay: 30_000,
      label: 'Restart',
      run: () => bridge.installUpdate(),
    })
  })
  /** Nobody should be surprised when it is over. Before the last day it only stands on top. */
  const reminds = () => {
    const { trial } = gate.get()
    if (!trial || trial - Date.now() > 86_400_000 || ui.get().welcome) return
    desk.say({
      text: `${timeLeft(trial)} to try Keni Mail`,
      icon: 'license',
      label: `Buy for ${SHOP.price}`,
      run: () => bridge.openExternal(SHOP.checkout),
    })
  }
  if (!shut) setTimeout(reminds, 2500)
  const rest = () => requestIdleCallback(() => void later().catch(fails), { timeout: 1200 })
  if (!shut) rest()
  // Somebody has entered a key, so now everything comes in that wasn't there before.
  gate.listen(() => {
    if (shut === !!gate.get().locked) return
    shut = !shut
    if (shut) return
    void Promise.all([loadAccounts(), loadLabels()])
      .then(() => first('All', 'newest'))
      .then(rest, fails)
  })
}

bridge.onFullscreen((full) => {
  if (full) root.dataset['full'] = ''
  else delete root.dataset['full']
})
bridge.onMaximized((big) => {
  if (big) root.dataset['big'] = ''
  else delete root.dataset['big']
})

begin().catch((error: unknown) => {
  const text = error instanceof Error ? error.message : 'Something went wrong.'
  document.getElementById('root')!.textContent = `Keni Mail can’t start. ${text}`
})
