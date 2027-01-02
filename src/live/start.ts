import '@fontsource-variable/inter/opsz.css'
// First, like on the design page. What comes later can change what is in here.
import '../../design/colors.css'
import '../../design/shape.css'
import '../../design/new.css'
import { desk, openSettings, ui } from '../../design/desk.ts'
import { gate } from '../../design/gate.tsx'
import type { Deed } from '../../design/keymap.ts'
import { start } from '../../design/new.tsx'
import { settings } from '../../design/settings.ts'
import { mind, setSource } from '../../design/source.ts'
import { firstTheme, followTheme } from '../../design/theme.ts'
import { NOTHING } from '../shared/menu.ts'
import { keyIn, SHOP, timeLeft } from '../shared/shop.ts'
import { tellUpdate } from '../shared/update.ts'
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
bridge.setTheme(firstTheme)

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
  const theme = (['system', 'light', 'dark'] as const).find((one) => name === `theme:${one}`)
  if (theme) return settings.save({ theme })
  const deed = COMMANDS[name]
  if (deed) desk.does(deed)
}

/** The app says what has happened before as soon as there is a page: a link that was clicked, a notification, a new
    version. The page isn't done then, so all of that waits until somebody is there for it. */
function kept<Args extends unknown[]>(listen: (run: (...args: Args) => void) => unknown) {
  let run: ((...args: Args) => void) | undefined
  const waiting: Args[] = []
  listen((...args) => {
    if (run) run(...args)
    else waiting.push(args)
  })
  return (then: (...args: Args) => void) => {
    run = then
    for (const args of waiting.splice(0)) then(...args)
  }
}
const onOpenThread = kept(bridge.onOpenThread)
const onMailto = kept(bridge.onMailto)
const onUpdate = kept(bridge.onUpdate)

/** Runs it once the page can open and say something, which is a moment after it was started. */
async function once(run: () => void) {
  const there = () => (['say', 'compose', 'open'] as const).every((one) => one in desk)
  for (let n = 0; n < 200 && !there(); n++) await new Promise((done) => setTimeout(done, 50))
  if (there()) run()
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
  followTheme(bridge.setTheme)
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
  onOpenThread((_account, thread) => void (thread && once(() => openThread(thread))))
  onMailto((link) => {
    const key = keyIn(link)
    if (!key) return void once(() => mailto(link))
    if (settings.get().license)
      return void once(() =>
        desk.say({ text: 'This computer has a license already', icon: 'license' }),
      )
    gate.save({ key })
    if (!gate.get().locked) openSettings('general', 'license')
  })
  bridge.onCommand(command)
  bridge.onTextMenu(({ x, y, words, editable, selected }) =>
    gate.save({ text: { at: { left: x, top: y }, words, editable, selected } }),
  )
  let told = ''
  onUpdate((update) => {
    const it = tellUpdate(update)
    if (!it) return
    // In the settings it stays. Saying it once is enough, even if the app finds it every few hours.
    gate.save({ update: it })
    if (told === it.text) return
    told = it.text
    void once(() =>
      desk.say({
        text: it.text,
        icon: 'gift',
        stay: 30_000,
        label: it.label,
        run: () => bridge.installUpdate(),
      }),
    )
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
