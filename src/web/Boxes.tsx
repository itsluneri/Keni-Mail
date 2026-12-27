import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import type { Own } from '../shared/types.ts'
import {
  allUp,
  arrange,
  DIVIDER,
  folderKey,
  isSystem,
  move,
  numbers,
  orderOf,
  raise,
  show,
  useBoxes,
  viewName,
  type Box,
} from './boxes.ts'
import { count } from './format.ts'
import { Icon } from './icons.tsx'
import { Fold, Glide, Roll, Trail } from './motion.tsx'
import { reach } from './Search.tsx'
import { useSort } from './sort.ts'
import {
  get,
  goView,
  openPanel,
  sameView,
  saveSettings,
  set,
  useAccount,
  useApp,
  type Spot,
} from './store.ts'
import { tip } from './Tip.tsx'
import { IconButton, Menu, type MenuItem } from './ui.tsx'

function useNumbers() {
  const counts = useApp((s) => s.counts)
  const drafts = useApp((s) => s.drafts.length)
  const mode = useApp((s) => s.settings?.numbers)
  return numbers(counts, drafts, mode)
}

const swap = () => {
  const side = get().settings?.layout === 'side'
  void saveSettings({ layout: side ? 'top' : 'side' })
}

type OnEdit = (at: Spot, key: string, from: HTMLElement | null, back: () => void) => void

function useMore(out: Box[], button: HTMLElement | null, onEdit: OnEdit, back: () => void) {
  const side = useApp((s) => s.settings?.layout === 'side')
  const view = useApp((s) => s.view)
  const totals = useNumbers()
  const item = (box: Box): MenuItem => ({
    label: box.label,
    icon: box.icon,
    ...(box.color ? { color: box.color } : {}),
    edit: (at) => onEdit(at, box.key, button, back),
    current: sameView(box.view, view),
    ...(totals[box.key] ? { hint: count(totals[box.key] ?? 0) } : {}),
    run: () => goView(box.view),
  })
  const own = out.filter((one) => one.view.kind === 'folder')
  const rest = [
    ...out.filter((one) => !own.includes(one)).map(item),
    ...(own.length && own.length < out.length ? [{ title: 'Folders' }] : []),
    ...own.map(item),
  ]
  const every = useApp((s) => !s.accountId)
  const up = useApp((s) => allUp(s.settings))
  const tools: MenuItem[] = [
    ...(every
      ? []
      : [
          {
            label: 'New folder…',
            icon: 'folder' as const,
            run: () => openPanel('folder', button, back),
          },
          {
            label: 'New category…',
            icon: 'tag' as const,
            run: () => openPanel('own', button, back),
          },
        ]),
    ...(side
      ? []
      : [
          {
            label: up ? 'Only categories in the bar' : 'Show all in the bar',
            icon: 'tabs' as const,
            run: () => raise(!up),
          },
        ]),
    { label: 'Sort and hide…', icon: 'sort', run: () => openPanel('boxes', button, back) },
    { label: side ? 'Show on top' : 'Show on the left', icon: 'sidebar', run: swap },
  ]
  return rest.length ? [...rest, 'line' as const, ...tools] : tools
}

function useBoxMenu() {
  const [menu, setMenu] = useState<{
    at: Spot
    key: string
    from: HTMLElement | null
    back?: () => void
  } | null>(null)
  const side = useApp((s) => s.settings?.layout === 'side')
  const settings = useApp((s) => s.settings)
  const account = useAccount()
  const open = (event: MouseEvent<HTMLElement>, key: string) => {
    event.preventDefault()
    setMenu({ at: { x: event.clientX, y: event.clientY }, key, from: event.currentTarget })
  }
  const openAt: OnEdit = (at, key, from, back) => setMenu({ at, key, from, back })
  const back = menu ? (menu.back ?? (() => setMenu(menu))) : undefined
  const folder =
    menu && account?.folders.find((one) => folderKey(account.id, one.path) === menu.key)
  const step = (key: string, by: -1 | 1) => {
    const { shown, folders } = arrange(settings, account)
    const line = shown.indexOf(null)
    const bar = side || line < 0 ? shown : shown.slice(0, line)
    const known = new Set([
      ...bar.map((one) => one?.key ?? DIVIDER),
      ...folders.map((one) => one.key),
    ])
    const order = orderOf(settings).filter(
      (one) => known.has(one) && one.startsWith('f:') === key.startsWith('f:'),
    )
    const at = order.indexOf(key) + by
    if (at < 0 || at >= order.length) return
    if (by < 0) move(key, order[at] ?? null)
    else move(key, null, order[at] ?? null)
  }
  const hidden = menu && settings?.hidden.includes(menu.key)
  const places = orderOf(settings)
  const inBar = !!menu && !hidden && places.indexOf(menu.key) < places.indexOf(DIVIDER)
  const node = menu && (
    <Menu
      anchor={menu.at}
      over={!!menu.back}
      onClose={() => setMenu(null)}
      items={[
        ...(side || inBar
          ? [
              {
                label: side ? 'Move up' : 'Move left',
                icon: side ? ('arrow-up' as const) : ('arrow-left' as const),
                run: () => step(menu.key, -1),
              },
              {
                label: side ? 'Move down' : 'Move right',
                icon: side ? ('arrow-down' as const) : ('arrow-right' as const),
                run: () => step(menu.key, 1),
              },
            ]
          : []),
        ...(side
          ? []
          : inBar
            ? [
                {
                  label: 'Put into •••',
                  icon: 'more' as const,
                  run: () => move(menu.key, null, DIVIDER),
                },
              ]
            : [
                {
                  label: 'Show in the bar',
                  icon: 'tabs' as const,
                  run: () => move(menu.key, DIVIDER),
                },
              ]),
        ...(menu.key.startsWith('f:') || folder
          ? []
          : [
              {
                label: 'Change icon…',
                icon: 'palette' as const,
                run: () => openPanel(`icon:${menu.key}`, menu.from, back),
              },
            ]),
        ...(side || !inBar
          ? [
              hidden
                ? {
                    label: 'Show',
                    icon: 'eye' as const,
                    run: () => show(menu.key, true),
                  }
                : {
                    label: 'Hide',
                    icon: 'eye-off' as const,
                    run: () => show(menu.key, false),
                  },
            ]
          : []),
        'line',
        ...(folder
          ? [
              {
                label: 'Edit folder…',
                icon: 'pencil' as const,
                run: () => openPanel(`folder:${folder.id}`, menu.from, back),
              },
            ]
          : []),
        ...(menu.key.startsWith('own:')
          ? [
              {
                label: 'Edit category…',
                icon: 'pencil' as const,
                run: () => openPanel(menu.key as Own, menu.from, back),
              },
            ]
          : []),
        {
          label: 'Sort and hide…',
          icon: 'sort',
          run: () => openPanel(folder ? 'folders' : 'boxes', menu.from, back),
        },
      ]}
    />
  )
  return { open, openAt, node }
}

function More({ out, onEdit }: { out: Box[]; onEdit: OnEdit }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const items = useMore(out, anchor, onEdit, () => setAnchor(anchor))
  const busy = useApp((s) => s.panel !== null)
  return (
    <>
      <IconButton
        icon="more"
        label="More mailboxes"
        className="icon-button box-more"
        aria-expanded={!!anchor}
        onClick={(event) => {
          if (get().panel !== null) set({ panel: null })
          setAnchor(anchor ? null : event.currentTarget)
        }}
      />
      {anchor && !busy && <Menu anchor={anchor} onClose={() => setAnchor(null)} items={items} />}
    </>
  )
}

function Tab({
  box,
  total,
  icon,
  bare,
  onMenu,
}: {
  box: Box
  total: number
  icon?: boolean
  bare?: boolean
  onMenu(event: MouseEvent<HTMLElement>, key: string): void
}) {
  const current = useApp((s) => sameView(s.view, box.view))
  return (
    <button
      type="button"
      className={bare && !current ? 'tab bare' : 'tab'}
      data-key={box.key}
      aria-current={current || undefined}
      {...(bare && !current ? { 'aria-label': box.label, ...tip(box.label) } : {})}
      data-color={box.color || undefined}
      onClick={() => goView(box.view)}
      onContextMenu={(event) => onMenu(event, box.key)}
    >
      {(icon || bare || box.view.kind === 'folder') && <Icon name={box.icon} size={16} />}
      {!(bare && !current) && <span>{box.label}</span>}
      <small>
        <Roll key={get().accountId} value={total} text={total > 0 ? count(total) : ''} />
      </small>
    </button>
  )
}

const ICONS = 28 * 5 + 4 * 4 + 12
const SMALL = 32
const LINE = 19
const GAP = 4

type Bare = 'none' | 'some' | 'all'

const isBare = (box: Box, bare: Bare) => bare === 'all' || (bare === 'some' && isSystem(box))

const fits = (room: number, widths: number[]) => {
  let left = room
  const over = widths.findIndex((one) => (left -= one + GAP) < 0)
  return over < 0 ? widths.length : over
}

export function BoxTabs() {
  const { shown, away, folders } = useBoxes()
  const account = useAccount()
  const view = useApp((s) => s.view)
  const searching = useApp((s) => s.searching)
  const totals = useNumbers()
  const ruler = useRef<HTMLDivElement>(null)
  const nav = useRef<HTMLElement>(null)
  const look = useApp((s) => s.settings?.tabs ?? 'names')
  const [{ keep, bare }, setPlan] = useState<{ keep: number; bare: Bare }>({
    keep: 5,
    bare: 'none',
  })
  const menu = useBoxMenu()
  const sort = useSort('x', move)

  const at = shown.indexOf(null)
  const bar = (at < 0 ? shown : shown.slice(0, at)).filter((one) => !!one)
  const low = at < 0 ? [] : shown.slice(at + 1).filter((one) => !!one)
  const tabs = bar.slice(0, keep)
  const rest = [...bar.slice(keep), ...low, ...away.filter((one) => !one.low), ...folders]
  const here = bar.findIndex((one) => sameView(one.view, view))
  const other: Box | null =
    here >= 0 || view.kind === 'search'
      ? null
      : (rest.find((one) => sameView(one.view, view)) ?? {
          key: '',
          view,
          label: viewName(view, account?.folders ?? []),
          icon: 'folder',
        })
  const extra = here >= keep ? (bar[here] ?? null) : other

  const clear = () => {
    const it = nav.current
    if (!it?.parentElement) return
    const room = searching ? it.parentElement.clientWidth - 128 - reach() - 12 : Infinity
    const out = (one: Element | null) =>
      one instanceof HTMLElement && one.offsetLeft + one.offsetWidth > room
    for (const one of it.children)
      one.toggleAttribute(
        'data-out',
        out(one.classList.contains('glide') ? it.querySelector('[aria-current]') : one),
      )
  }

  const measure = () => {
    clear()
    const box = nav.current?.parentElement
    const row = ruler.current
    if (!box || !row) return
    const widths = [...row.children].map((one) => (one as HTMLElement).offsetWidth)
    const numbered = [...row.children].map(
      (one) => one.querySelector<HTMLElement>('small')?.offsetWidth ?? 0,
    )
    const full = widths.slice(0, bar.length)
    const small = (some: Bare) =>
      full.map((one, index) => {
        const box = bar[index]
        const extra = numbered[index] ?? 0
        return box && isBare(box, some) && index !== here ? 34 + (extra ? extra + 6 : 0) : one
      })
    const room = box.clientWidth - 12 - ICONS - SMALL
    const plan = (mine: number[]) => {
      const beside = (width: number) => fits(room - width - GAP - LINE, mine)
      const all = other ? beside(widths.at(-1) ?? 0) : fits(room, mine)
      return here >= all ? Math.min(here, beside((mine[here] ?? 0) + 24)) : all
    }
    const steps: Bare[] = look === 'icons' ? ['all'] : ['none', 'some', 'all']
    const plans = steps.map((bare) => ({ bare, keep: plan(small(bare)) }))
    const next = plans.find((one) => one.keep >= bar.length) ?? plans.at(-1)!
    setPlan((old) => (old.keep === next.keep && old.bare === next.bare ? old : next))
  }
  useLayoutEffect(measure)
  useLayoutEffect(() => {
    const box = nav.current?.parentElement
    if (!box) return
    const watch = new ResizeObserver(() => latest.current())
    watch.observe(box)
    void document.fonts.ready.then(() => latest.current())
    return () => watch.disconnect()
  }, [])
  const latest = useRef(measure)
  latest.current = measure

  return (
    <>
      <nav ref={nav} className="tabs" aria-label="Mailboxes" onPointerDown={sort}>
        <Glide jump />
        {tabs.map((box) => (
          <Tab
            key={box.key}
            box={box}
            bare={isBare(box, bare)}
            icon={look !== 'names'}
            total={totals[box.key] ?? 0}
            onMenu={menu.open}
          />
        ))}
        {extra && (
          <>
            <i className="tab-line" />
            <Tab
              key="extra"
              icon
              box={extra}
              total={0}
              onMenu={(event, key) => key && menu.open(event, key)}
            />
          </>
        )}
        <More out={rest} onEdit={menu.openAt} />
      </nav>
      <div ref={ruler} className="tabs ruler" aria-hidden inert>
        {[...bar, ...(other ? [other] : [])].map((box) => {
          const total = box === other ? 0 : (totals[box.key] ?? 0)
          return (
            <span key={box.key} className="tab">
              {(box === other || look !== 'names' || box.view.kind === 'folder') && (
                <Icon name={box.icon} size={16} />
              )}
              {box.label}
              <small>{total > 0 ? count(total) : ''}</small>
            </span>
          )
        })}
      </div>
      {menu.node}
    </>
  )
}

export function BoxSide() {
  const { shown, away: hidden, folders } = useBoxes()
  const view = useApp((s) => s.view)
  const away = useApp((s) => s.route.name === 'add')
  const totals = useNumbers()
  const menu = useBoxMenu()
  const sort = useSort('y', move)
  const open = useApp((s) => !!s.settings?.foldersOpen)
  const list = useRef<HTMLDivElement>(null)
  const had = useRef(new Set(folders.map((box) => box.key)))
  useLayoutEffect(() => {
    const fresh = folders.filter((box) => !had.current.has(box.key))
    had.current = new Set(folders.map((box) => box.key))
    const [one] = fresh
    if (!one || fresh.length > 1) return
    const timer = setTimeout(
      () =>
        list.current
          ?.querySelector(`[data-key="${CSS.escape(one.key)}"]`)
          ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
      340,
    )
    return () => clearTimeout(timer)
  }, [folders.map((box) => box.key).join()])
  const here = folders.filter((box) => !away && sameView(box.view, view))
  const unread = folders.reduce(
    (sum, box) => sum + (here.includes(box) ? 0 : (totals[box.key] ?? 0)),
    0,
  )
  const row = (box: Box) => {
    const current = !away && sameView(box.view, view)
    const total = totals[box.key] ?? 0
    return (
      <button
        key={box.key}
        type="button"
        className="side-row"
        data-key={box.key}
        data-tip={box.label}
        data-color={box.color || undefined}
        aria-current={current || undefined}
        onClick={() => goView(box.view)}
        onContextMenu={(event) => menu.open(event, box.key)}
      >
        <Icon name={box.icon} size={16} />
        <span>{box.label}</span>
        <small>
          <Roll key={get().accountId} value={total} text={total > 0 ? count(total) : ''} />
        </small>
      </button>
    )
  }
  return (
    <nav className="side" aria-label="Mailboxes">
      <div className="side-scroll" ref={list}>
        <div className="side-list" onPointerDown={sort}>
          <Glide jump />
          <Trail />
          {shown.map((box) =>
            box ? row(box) : <i key="|" className="side-line" data-key="|" data-fixed="" />,
          )}
        </div>
        {folders.length > 0 && (
          <>
            <header className="side-head">
              <button
                type="button"
                className="side-fold"
                aria-expanded={open}
                onClick={() => void saveSettings({ foldersOpen: !open })}
              >
                <span>Folders</span>
                <Icon name="chevron-right" size={12} />
                {!open && unread > 0 && <small>{count(unread)}</small>}
              </button>
              <IconButton
                icon="plus"
                label="New folder"
                data-toggles
                onClick={(event) =>
                  get().panel === null
                    ? openPanel('folder', event.currentTarget)
                    : set({ panel: null })
                }
              />
            </header>
            <Fold open={open}>
              <div className="side-list" onPointerDown={sort}>
                <Glide jump />
                <Trail />
                {folders.map(row)}
              </div>
            </Fold>
            {!open && here.length > 0 && (
              <div className="side-list">
                <Glide jump />
                {here.map(row)}
              </div>
            )}
          </>
        )}
      </div>
      <More out={hidden} onEdit={menu.openAt} />
      {menu.node}
    </nav>
  )
}

export function BoxTitle() {
  const { shown, away, folders } = useBoxes()
  const view = useApp((s) => s.view)
  const box = [...shown, ...away, ...folders].find((one) => one && sameView(one.view, view))
  return (
    <div className="box-title">
      <strong>{view.kind === 'search' ? 'Search' : (box?.label ?? '')}</strong>
    </div>
  )
}
