import { NOTHING, type MenuState } from '../shared/menu.ts'
import { arrange, numbers, type Box } from './boxes.ts'
import { bridge } from './engine.ts'
import { isLocked, canUndo, get, sameView, subscribe, targets } from './store.ts'

export const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

function stateNow(): MenuState {
  const state = get()
  const { accounts, accountId, counts, drafts, page, route, settings, thread, view } = state
  const account = accounts.find((one) => one.id === accountId)
  if (!accounts.length || state.welcome || isLocked(state)) return NOTHING
  const reading = route.name === 'thread' ? thread : null
  const ids = targets()
  const rows = page.rows.filter((row) => ids.includes(row.id))
  const totals = numbers(counts, drafts.length, settings?.numbers)
  const { shown, folders } = arrange(settings, account)
  const line = (box: Box) => ({
    key: box.key,
    label: box.label,
    icon: box.icon,
    count: totals[box.key] ?? 0,
    current: route.name === 'list' && sameView(box.view, view),
  })
  return {
    signedIn: true,
    composing: route.name === 'compose',
    typing: typing(document.activeElement),
    picked: ids.length,
    unread: !reading && rows.some((row) => row.unread),
    starred: reading ? reading.starred : rows.length > 0 && rows.every((row) => row.starred),
    place: reading ? reading.role : view.kind === 'role' ? view.role : null,
    undo: canUndo(),
    boxes: shown.map((box) => box && line(box)),
    folders: folders.map(line),
    accounts: accounts.map((one) => ({
      id: one.id,
      label: one.email,
      count: one.unread,
      current: one.id === accountId,
    })),
    look: settings && {
      theme: settings.theme,
      layout: settings.layout,
      senders: settings.senders,
      images: settings.images,
    },
  }
}

export function reportMenu() {
  let last = ''
  let timer: ReturnType<typeof setTimeout> | undefined
  const report = () => {
    timer = undefined
    if (!get().ready) return
    const state = stateNow()
    const text = JSON.stringify(state)
    if (text === last) return
    last = text
    bridge.setMenu(state)
  }
  const soon = () => (timer ??= setTimeout(report, 80))
  const off = subscribe(soon)
  addEventListener('focusin', soon)
  addEventListener('focusout', soon)
  soon()
  return () => {
    off()
    clearTimeout(timer)
    removeEventListener('focusin', soon)
    removeEventListener('focusout', soon)
  }
}
