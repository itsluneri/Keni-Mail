import { useMemo } from 'react'
import type { Action } from '../shared/types.ts'
import { arrange } from './boxes.ts'
import { compose, forward, reply } from './compose.ts'
import { bridge, engine } from './engine.ts'
import { ask, isReady, suggest, toggleAssist } from './Assist.tsx'
import { Finder, type Find } from './Finder.tsx'
import type { IconName } from './icons.tsx'
import {
  accountFor,
  act,
  finish,
  get,
  extras,
  goAccount,
  goView,
  mute,
  readAll,
  openLabel,
  openMove,
  openOwn,
  openPanel,
  openSearch,
  saveSettings,
  set,
  targets,
  toggleRead,
  toggleStar,
  useApp,
  type Panel,
} from './store.ts'
import { printMail } from './print.ts'
import { Popover } from './ui.tsx'

const WIDTH = 480

const PAGES: [Panel, string, IconName][] = [
  ['main', 'Settings', 'settings'],
  ['accounts', 'Account settings', 'at-sign'],
  ['mail', 'Mail settings', 'mail'],
  ['news', 'Notification settings', 'bell'],
  ['boxes', 'Mailboxes and folders', 'sort'],
  ['labels', 'Edit labels', 'tag'],
  ['rules', 'Rules and blocked senders', 'filter'],
  ['templates', 'Templates', 'clipboard'],
  ['ai', 'AI settings', 'ask'],
  ['keys', 'Keyboard shortcuts', 'bolt'],
  ['about', 'About Keni Mail', 'rocket'],
]

/** Runs after the palette is gone, so menus can find their place. */
const next = (run: () => unknown) => () => void requestAnimationFrame(() => void run())

function commands(): Find[] {
  const { accounts, accountId, labels, route, settings, thread } = get()
  const ids = targets()
  const account = accounts.find((one) => one.id === accountId)
  const { shown, away, folders, gone } = arrange(settings, account)
  const boxes = [...shown, ...away, ...folders, ...gone].filter((one) => !!one)
  const bar = shown.filter((one) => !!one)
  const open = async () =>
    route.name === 'thread' ? thread : engine.thread(accountFor(ids[0]), ids[0] ?? '')
  const answer = (run: (it: NonNullable<Awaited<ReturnType<typeof open>>>) => unknown) =>
    next(async () => {
      const it = await open()
      if (it) await run(it)
    })
  const does = (action: Action, label: string, icon: IconName, hint?: string): Find => ({
    key: action,
    label,
    icon,
    hint,
    run: () => void act(action, ids),
  })
  const mail: Find[] = ids.length
    ? [
        ...(ids.length === 1
          ? [
              {
                key: 'reply',
                label: 'Reply',
                icon: 'reply' as const,
                hint: 'R',
                run: answer((it) => reply(it, false)),
              },
              {
                key: 'reply-all',
                label: 'Reply to all',
                icon: 'users' as const,
                hint: 'A',
                run: answer((it) => reply(it, true)),
              },
              ...(isReady(accountFor(ids[0]))
                ? [
                    {
                      key: 'suggest',
                      label: 'Suggest a reply',
                      icon: 'ask' as const,
                      hint: 'I',
                      run: answer((it) => suggest(it)),
                    },
                  ]
                : []),
              {
                key: 'forward',
                label: 'Forward',
                icon: 'forward' as const,
                hint: 'F',
                run: answer((it) => forward(it)),
              },
              {
                key: 'print',
                label: 'Print',
                icon: 'printer' as const,
                hint: bridge.platform === 'darwin' ? '⌘P' : 'Ctrl P',
                run: answer((it) => printMail('print', it)),
              },
              {
                key: 'pdf',
                label: 'Save as PDF',
                icon: 'file-text' as const,
                run: answer((it) => printMail('pdf', it)),
              },
              {
                key: 'own',
                label: 'Open in its own window',
                icon: 'window' as const,
                hint: '⇧O',
                run: () => openOwn(ids[0]),
              },
            ]
          : []),
        {
          key: 'done',
          label: 'Done, nothing left to do',
          icon: 'check-circle',
          hint: 'D',
          run: () => void finish(ids),
        },
        does('archive', 'Archive', 'archive', 'E'),
        {
          key: 'label',
          label: 'Label…',
          icon: 'tag',
          hint: 'L',
          run: next(() => openLabel(undefined, ids)),
        },
        {
          key: 'move',
          label: 'Move to a folder…',
          icon: 'folder',
          hint: 'V',
          run: next(() => openMove(undefined, ids)),
        },
        {
          key: 'star',
          label: 'Star or unstar',
          icon: 'star',
          hint: 'S',
          run: () => void toggleStar(ids),
        },
        {
          key: 'unread',
          label: 'Mark as read or unread',
          icon: 'mail-unread',
          hint: 'U',
          run: () => void toggleRead(ids),
        },
        { key: 'mute', label: 'Mute', icon: 'bell-off', hint: 'M', run: () => void mute(ids) },
        does('trash', 'Move to Trash', 'trash', '#'),
        does('junk', 'Move to Spam', 'octagon', '!'),
      ]
    : []
  return [
    { key: 'new', label: 'New message', icon: 'edit', hint: 'C', run: () => compose() },
    ...mail,
    {
      key: 'ask',
      label: 'Ask about your mail',
      icon: 'ask',
      hint: bridge.platform === 'darwin' ? '⌘J' : 'Ctrl J',
      run: next(toggleAssist),
    },
    { key: 'find', label: 'Search mail', icon: 'search', hint: '/', run: next(openSearch) },
    ...boxes.map((box) => {
      const at = bar.indexOf(box)
      return {
        key: `box ${box.key}`,
        label: `Go to ${box.label}`,
        icon: box.icon,
        color: box.color,
        hint: at >= 0 && at < 9 ? String(at + 1) : undefined,
        run: () => goView(box.view),
      }
    }),
    ...labels
      .filter((one) => one.on && !boxes.some((box) => box.key === `l:${one.id}`))
      .map((one) => ({
        key: `label ${one.id}`,
        label: `Go to label ${one.name}`,
        icon: 'tag' as const,
        color: one.color,
        run: () => goView({ kind: 'label', id: one.id }),
      })),
    ...(accounts.length > 1
      ? [
          {
            key: 'account 0',
            label: 'All accounts at once',
            icon: 'layers' as const,
            run: () => void goAccount(0),
          },
          ...accounts.map((one) => ({
            key: `account ${one.id}`,
            label: `Switch to ${one.email}`,
            icon: 'at-sign' as const,
            run: () => void goAccount(one.id),
          })),
        ]
      : []),
    ...accounts.flatMap((one) =>
      extras(one).map(({ address }) => ({
        key: `account ${address}`,
        label: `Switch to ${address}`,
        icon: 'at-sign' as const,
        run: () => void goAccount(one.id, address),
      })),
    ),
    {
      key: 'theme',
      label: settings?.theme === 'dark' ? 'Light mode' : 'Dark mode',
      icon: 'sun',
      run: () => void saveSettings({ theme: settings?.theme === 'dark' ? 'light' : 'dark' }),
    },
    {
      key: 'sync',
      label: 'Check for new mail',
      icon: 'refresh',
      run: () => void engine.sync(accountId),
    },
    {
      key: 'read all',
      label: 'Mark everything here as read',
      icon: 'mail-open',
      hint: '⇧U',
      run: () => void readAll(),
    },
    ...PAGES.map(([panel, label, icon]) => ({
      key: `page ${panel}`,
      label,
      icon,
      run: next(() => openPanel(panel)),
    })),
  ]
}

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

function score(label: string, query: string[]) {
  const parts = words(label)
  let sum = 0
  for (const one of query) {
    const start = parts.findIndex((part) => part.startsWith(one))
    if (start >= 0) sum += start ? 2 : 1
    else if (label.toLowerCase().includes(one)) sum += 4
    else return 0
  }
  return sum
}

export function Palette() {
  const spot = useMemo(
    () => ({ x: Math.max(14, (innerWidth - WIDTH) / 2), y: Math.min(96, innerHeight / 8) }),
    [],
  )
  const all = useMemo(commands, [])
  const close = () => set({ palette: false })
  const find = (text: string): Find[] => {
    const query = words(text)
    if (!query.length) return all
    const found = all
      .map((one) => ({ one, score: score(one.label, query) }))
      .filter((it) => it.score > 0)
      .sort((a, b) => a.score - b.score)
      .map((it) => it.one)
    return [
      ...found,
      {
        key: 'search',
        label: `Search mail for “${text}”`,
        icon: 'search',
        run: () => goView({ kind: 'search', query: text }),
      },
      ...(isReady()
        ? [
            {
              key: 'say',
              label: `Ask “${text}”`,
              icon: 'ask' as const,
              run: () => ask(text),
            },
          ]
        : []),
    ]
  }
  return (
    <Popover anchor={spot} onClose={close}>
      <div className="palette" style={{ width: WIDTH }}>
        <Finder
          icon="keyboard"
          label="What do you want to do?"
          placeholder="What do you want to do?"
          find={find}
          onClose={close}
        />
      </div>
    </Popover>
  )
}

export const usePalette = () => useApp((s) => s.palette)
