import { useEffect, useRef } from 'react'
import type { TextMenu } from '../main/preload.ts'
import { AddAccount } from './AddAccount.tsx'
import { Alone } from './Alone.tsx'
import { toggleBeside } from './Beside.tsx'
import { Asking } from './Asking.tsx'
import { arrange, home } from './boxes.ts'
import { ComposeView } from './ComposeView.tsx'
import { closeCompose, compose, forward, mailto, reply } from './compose.ts'
import { alone, bridge, engine } from './engine.ts'
import { MoveMenu } from './Folders.tsx'
import { LabelMenu } from './Labels.tsx'
import { Locked } from './Locked.tsx'
import { NewsStack } from './News.tsx'
import { Assist, isReady, suggest, toggleAssist } from './Assist.tsx'
import { AccountTabs, ListHeader } from './Header.tsx'
import { Icon } from './icons.tsx'
import { List } from './List.tsx'
import { Unfold, useLeave } from './motion.tsx'
import { SettingsMenu } from './SettingsMenu.tsx'
import { SettingsWindow } from './SettingsWindow.tsx'
import { Needs, useColumn } from './Needs.tsx'
import { Side } from './Side.tsx'
import { SignIn } from './SignIn.tsx'
import { Palette, usePalette } from './Palette.tsx'
import { Preview } from './Preview.tsx'
import { printMail } from './print.ts'
import { LinkHint, Tips } from './Tip.tsx'
import { ThreadView } from './ThreadView.tsx'
import { reportMenu, typing } from './menu.ts'
import { Menu } from './ui.tsx'
import { Welcome } from './Welcome.tsx'
import { WindowButtons } from './WindowButtons.tsx'
import type { Toast as Note } from './store.ts'
import {
  accountFor,
  act,
  closeSearch,
  finish,
  mute,
  readAll,
  get,
  goAccount,
  goList,
  goView,
  toggleRead,
  isLocked,
  openLabel,
  openMove,
  openOwn,
  openPanel,
  openRow,
  openSearch,
  saveSettings,
  sameView,
  set,
  step,
  targets,
  toggleSelect,
  toggleStar,
  undoLast,
  useApp,
} from './store.ts'

function escape() {
  const { route, selected, view, accounts, searching } = get()
  if (route.name === 'compose') return closeCompose()
  if (route.name === 'add' && !accounts.length) return
  if (route.name !== 'list') return goList()
  if (selected.size) return set({ selected: new Set() })
  if (searching) return closeSearch()
  if (!sameView(view, home())) goView(home())
}

const press = (selector: string) => document.querySelector<HTMLElement>(selector)?.click()

function snoozeKey() {
  if (document.querySelector('[data-snooze]')) return press('[data-snooze]')
  set({ reveal: get().reveal + 1 })
  let left = 20
  const look = () => {
    const button = document.querySelector<HTMLElement>(
      '.row[data-current] .quick [data-icon=clock]',
    )
    if (button) button.click()
    else if (left--) requestAnimationFrame(look)
  }
  requestAnimationFrame(() => requestAnimationFrame(look))
}

function keys(event: KeyboardEvent) {
  const state = get()
  if (state.welcome || isLocked(state) || state.signIns.length || state.preview) return
  const mod = event.metaKey || event.ctrlKey
  // Holding a key only moves through the list. It must not trash ten mails.
  if (event.repeat && (mod || !/^(j|k|Arrow(Up|Down))$/.test(event.key))) return
  if (mod && !event.altKey && event.key === '0' && state.accounts.length > 1) {
    void goAccount(0)
    return event.preventDefault()
  }
  if (mod && !event.altKey && /^[1-9]$/.test(event.key)) {
    const account = state.accounts[Number(event.key) - 1]
    if (account) goAccount(account.id)
    return event.preventDefault()
  }
  if (mod && !event.altKey && event.key.toLowerCase() === 'p') {
    event.preventDefault()
    return void print()
  }
  if (mod && !event.altKey && event.key.toLowerCase() === 'k' && state.accounts.length) {
    if (event.defaultPrevented || alone) return
    // What it does happens behind the settings, so they make room.
    set({ palette: !state.palette, ...(state.palette ? {} : { panel: null }) })
    return event.preventDefault()
  }
  if (mod && !event.altKey && event.key.toLowerCase() === 'j' && state.accounts.length && !alone) {
    toggleAssist()
    return event.preventDefault()
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    return escape()
  }
  if (
    mod ||
    event.altKey ||
    typing(event.target) ||
    state.panel !== null ||
    document.querySelector('.popover:not([data-leaving])')
  )
    return
  const { route, cursor, thread, page } = state
  if (route.name !== 'list' && route.name !== 'thread') return
  const reading = route.name === 'thread' ? thread : null
  const onButton = event.target instanceof HTMLButtonElement
  if (onButton && /^(j|k|ArrowUp|ArrowDown)$/.test(event.key)) event.target.blur()

  const run = (): unknown => {
    switch (event.key) {
      case 'j':
        return step(1)
      case 'k':
        return step(-1)
      case 'ArrowDown':
        return reading ? null : step(1)
      case 'ArrowUp':
        return reading ? null : step(-1)
      case 'Enter':
      case 'o':
        return reading || onButton || cursor < 0 ? null : openRow(cursor)
      case 'O':
        return targets().length === 1 ? openOwn() : null
      case 'ArrowLeft':
        return reading && !alone ? goList() : null
      case 'e':
        return act('archive')
      case '#':
      case 'Backspace':
      case 'Delete':
        return act('trash')
      case '!':
        return act('junk')
      case 's':
        return toggleStar()
      case 'u':
        return toggleRead()
      case 'h':
        return targets().length ? snoozeKey() : null
      case 'v':
        return targets().length ? openMove() : null
      case 'l':
        return targets().length ? openLabel() : null
      case 'd':
        return targets().length ? finish() : null
      case 'U':
        // With Caps Lock on, a plain U comes in like this too.
        if (!event.shiftKey) return null
        return get().route.name === 'list' ? readAll() : null
      case 'm':
        return targets().length ? mute() : null
      case 'w':
        return document.querySelector('[data-wait]') ? press('[data-wait]') : null
      case 'i':
        return reading && isReady(reading.accountId) ? suggest(reading) : null
      case 'z':
        return undoLast()
      case 'b':
        return reading ? toggleBeside() : null
      case '?':
        return openPanel('keys')
      case 'c':
        return compose()
      case '/':
        return openSearch()
      case 'x': {
        const row = page.rows[cursor]
        return row && !reading ? toggleSelect(row.id) : null
      }
      case 'r':
        return reading ? reply(reading, false) : null
      case 'a':
        return reading ? reply(reading, true) : null
      case 'f':
        return reading ? forward(reading) : null
      default: {
        if (!/^[1-9]$/.test(event.key)) return null
        const account = state.accounts.find((one) => one.id === state.accountId)
        const box = arrange(state.settings, account).shown.filter((one) => !!one)[
          Number(event.key) - 1
        ]
        return box ? goView(box.view) : null
      }
    }
  }
  if (run() !== null) event.preventDefault()
}

async function print(what: 'print' | 'pdf' = 'print') {
  const { route, thread } = get()
  const [id, more] = targets()
  if (!id || more || typing(document.activeElement)) return
  const it = route.name === 'thread' ? thread : await engine.thread(accountFor(id), id)
  if (it) await printMail(what, it)
}

async function answer(kind: 'reply' | 'reply-all' | 'forward') {
  const { accountId, route, thread } = get()
  const [id] = targets()
  const it = route.name === 'thread' ? thread : id ? await engine.thread(accountId, id) : null
  if (!it) return
  if (kind === 'forward') await forward(it)
  else await reply(it, kind === 'reply-all')
}

function selectAll() {
  const { page, route } = get()
  if (typing(document.activeElement) || route.name !== 'list') return bridge.edit('selectAll')
  set({ selected: new Set(page.rows.map((row) => row.id)) })
}

const find = (selector: string) => document.querySelector<HTMLElement>(selector)

function command(name: string) {
  const { accounts, accountId, panel, settings } = get()
  if (name === 'add-account') return set({ route: { name: 'add' }, panel: null })
  if (name === 'select-all') return selectAll()
  const busy = typing(document.activeElement)
  if (name === 'undo' && busy) return bridge.edit('undo')
  if (name === 'redo') return bridge.edit('redo')
  if (!accounts.length || get().welcome || isLocked(get())) return
  const [kind = '', value = ''] = name.split(/:(.*)/s)
  switch (kind) {
    case 'undo':
      return undoLast()
    case 'compose':
      return compose()
    case 'settings':
      return panel === null ? openPanel('main') : set({ panel: null })
    case 'shortcuts':
      return openPanel('keys')
    case 'boxes':
      return openPanel('boxes', find('.box-more'))
    case 'new-category':
      return openPanel('own', find('.box-more'))
    case 'new-folder':
      return openPanel('folder', find('.side-head .icon-button') ?? find('.box-more'))
    case 'search':
      return openSearch()
    case 'sync':
      return void engine.sync(accountId)
    case 'print':
    case 'pdf':
      return void print(kind)
    case 'theme':
    case 'layout':
    case 'senders':
      return void saveSettings({ [kind]: value })
    case 'images':
      return void saveSettings({ images: settings?.images === 'always' ? 'ask' : 'always' })
    case 'account':
      return void goAccount(Number(value))
    case 'box': {
      const account = accounts.find((one) => one.id === accountId)
      const { shown, folders } = arrange(settings, account)
      const box = [...shown, ...folders].find((one) => one?.key === value)
      return box && goView(box.view)
    }
    case 'send':
      return press('[data-send]')
    case 'attach':
      return press('[data-attach]')
  }
  if (busy) return
  switch (kind) {
    case 'reply':
    case 'reply-all':
    case 'forward':
      return void answer(kind)
    case 'read':
      return void toggleRead()
    case 'star':
      return void toggleStar()
    case 'snooze':
      return targets().length ? snoozeKey() : undefined
    case 'move':
      return openMove()
    case 'archive':
    case 'inbox':
    case 'junk':
    case 'trash':
      return void act(kind)
  }
}

function Shown({ toast }: { toast: Note }) {
  const box = useRef<HTMLDivElement>(null)
  const keyed = useApp((s) => s.route.name === 'list' || s.route.name === 'thread')
  useLeave(box)
  return (
    <div
      ref={box}
      className="toast"
      role="status"
      data-plain={!toast.action || undefined}
      data-bad={toast.bad || undefined}
    >
      {toast.wait && (
        <svg className="ring" viewBox="0 0 16 16" width={14} height={14} aria-hidden>
          <circle cx={8} cy={8} r={6.5} />
          <circle cx={8} cy={8} r={6.5} style={{ animationDuration: `${toast.wait}ms` }} />
        </svg>
      )}
      {toast.bad && <Icon name="alert-circle" size={16} />}
      <span>{toast.text}</span>
      {toast.action && (
        <button type="button" className="toast-action" onClick={toast.action.run}>
          {toast.action.label}
          {toast.action.label === 'Undo' && keyed && <kbd>Z</kbd>}
        </button>
      )}
    </div>
  )
}

function TextTools({ menu }: { menu: TextMenu }) {
  const key = bridge.platform === 'darwin' ? '⌘' : 'Ctrl+'
  const { words, editable, selected } = menu
  return (
    <Menu
      keep
      anchor={menu}
      onClose={() => set({ textMenu: null })}
      items={[
        ...words.map((word) => ({ label: word, run: () => bridge.spell(word) })),
        ...(words.length ? ['line' as const] : []),
        ...(editable && selected
          ? [
              {
                label: 'Cut',
                icon: 'scissors' as const,
                hint: `${key}X`,
                run: () => bridge.edit('cut'),
              },
            ]
          : []),
        ...(selected
          ? [
              {
                label: 'Copy',
                icon: 'copy' as const,
                hint: `${key}C`,
                run: () => bridge.edit('copy'),
              },
            ]
          : []),
        ...(editable
          ? [
              {
                label: 'Paste',
                icon: 'clipboard' as const,
                hint: `${key}V`,
                run: () => bridge.edit('paste'),
              },
            ]
          : []),
      ]}
    />
  )
}

function Toast() {
  const toast = useApp((s) => s.toast)
  return toast && <Shown key={toast.id} toast={toast} />
}

function drop() {
  const it = document.activeElement
  if (it instanceof HTMLButtonElement) it.blur()
}

function letGo(event: MouseEvent) {
  if (event.detail)
    (event.target as Element).closest<HTMLElement>('.icon-button, .update-tag')?.blur()
}

export function App() {
  const ready = useApp((s) => s.ready)
  const route = useApp((s) => s.route)
  const panel = useApp((s) => s.panel)
  const spot = useApp((s) => s.spot)
  const moving = useApp((s) => s.moving)
  const welcome = useApp((s) => s.welcome)
  const labeling = useApp((s) => s.labeling)
  const palette = usePalette()
  const locked = useApp(isLocked)
  const textMenu = useApp((s) => s.textMenu)
  const side = useApp((s) => s.settings?.layout === 'side' && s.accounts.length > 0)
  const column = useColumn()
  const searching = useApp((s) => s.searching)
  const asking = useApp((s) => !!s.settings?.ai && s.settings.aiSide && s.accounts.length > 0)

  useEffect(() => {
    addEventListener('keydown', keys)
    addEventListener('click', letGo)
    addEventListener('contextmenu', drop)
    const off = [
      bridge.onCommand(command),
      bridge.onMailto(mailto),
      bridge.onTextMenu((textMenu) => set({ textMenu })),
      reportMenu(),
    ]
    return () => {
      removeEventListener('keydown', keys)
      removeEventListener('click', letGo)
      removeEventListener('contextmenu', drop)
      off.forEach((run) => run())
    }
  }, [])

  if (alone)
    return (
      <div className="app">
        {ready && !locked && <Alone />}
        {moving && <MoveMenu key={moving.ids.join()} moving={moving} />}
        {labeling && <LabelMenu key={labeling.ids.join()} moving={labeling} />}
        <Preview />
        <Toast />
        <LinkHint />
        <Tips />
        {textMenu && <TextTools menu={textMenu} />}
        <WindowButtons />
      </div>
    )

  return (
    <div className="app" data-side={(side && ready && !welcome && !locked) || undefined}>
      {locked ? (
        <Locked />
      ) : welcome ? (
        <Welcome />
      ) : (
        <Unfold open={!side}>
          <AccountTabs />
        </Unfold>
      )}
      {ready && !welcome && !locked && (
        <div className="body">
          <Unfold side open={side}>
            <Side />
          </Unfold>
          <Unfold side open={column}>
            <aside className="side needs-side" aria-label="Needs you">
              <div className="side-scroll">
                <Needs alone />
              </div>
            </aside>
          </Unfold>
          <main
            className={route.name === 'add' ? undefined : 'frame'}
            data-beside={asking || undefined}
          >
            {/* It stays while you read and write, so only what is below it changes. */}
            {(route.name === 'list' || (route.name !== 'add' && (!side || searching))) && (
              <ListHeader />
            )}
            {route.name === 'list' && <List />}
            {route.name === 'thread' && <ThreadView />}
            {route.name === 'compose' && (
              <ComposeView
                key={route.draft.id}
                draft={route.draft}
                note={route.note}
                template={route.template}
              />
            )}
            {route.name === 'add' && <AddAccount />}
          </main>
          <Assist />
        </div>
      )}
      {moving && <MoveMenu key={moving.ids.join()} moving={moving} />}
      {labeling && <LabelMenu key={labeling.ids.join()} moving={labeling} />}
      {palette && <Palette />}
      <Preview />
      <Asking />
      <NewsStack />
      <Toast />
      <LinkHint />
      <Tips />
      {panel !== null &&
        (spot ? <SettingsMenu panel={panel} spot={spot} /> : <SettingsWindow panel={panel} />)}
      {textMenu && <TextTools menu={textMenu} />}
      {!locked && <SignIn />}
      <WindowButtons />
    </div>
  )
}
