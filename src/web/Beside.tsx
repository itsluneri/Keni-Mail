import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ThreadRow } from '../shared/types.ts'
import { useBoxes } from './boxes.ts'
import { count, short } from './format.ts'
import { Icon } from './icons.tsx'
import { Trail } from './motion.tsx'
import { get, openRow, reachEnd, sameView, saveSettings, useApp } from './store.ts'
import { IconButton } from './ui.tsx'

const ROW = 52
const OPEN_AFTER = 70
const SHUT_AFTER = 220
/** The list and a mail you can still read comfortably next to it. */
const ROOM = 800

/** Other sidebars take space too, so this looks at the page and not at the window. */
function useRoom(box: RefObject<HTMLElement | null>) {
  const [on, setOn] = useState(false)
  useLayoutEffect(() => {
    const page = box.current?.parentElement
    if (!page) return
    const look = () => setOn(page.clientWidth >= ROOM)
    look()
    const watch = new ResizeObserver(look)
    watch.observe(page)
    return () => watch.disconnect()
  }, [])
  return on
}

export const toggleBeside = () =>
  void saveSettings({ beside: get().settings?.beside === 'open' ? 'hover' : 'open' })

function Line({ row, index, current }: { row: ThreadRow; index: number; current: boolean }) {
  return (
    <button
      type="button"
      className="beside-row"
      style={{ top: index * ROW }}
      data-unread={row.unread || undefined}
      aria-current={current || undefined}
      onClick={() => openRow(index)}
    >
      <span className="name">{row.sender}</span>
      <time>{short(row.date)}</time>
      <span className="subject">{row.subject}</span>
      <i className="dot" />
    </button>
  )
}

/** The other mails of the mailbox, tucked behind the left edge of an open mail. */
export function Beside({ onDock }: { onDock(on: boolean): void }) {
  const rows = useApp((s) => s.page.rows)
  const total = useApp((s) => s.page.total)
  const cursor = useApp((s) => s.cursor)
  const thread = useApp((s) => s.thread?.id)
  const view = useApp((s) => s.view)
  const kept = useApp((s) => s.settings?.beside === 'open')
  const [near, setNear] = useState(false)
  const [range, setRange] = useState({ from: 0, to: 24 })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const docked = useRoom(box) && kept
  const { shown, away, folders } = useBoxes()
  const here = [...shown, ...away, ...folders].find((one) => one && sameView(one.view, view))
  const open = docked || near
  const at = rows[cursor]?.id === thread ? cursor : rows.findIndex((row) => row.id === thread)

  useLayoutEffect(() => onDock(docked), [docked])
  useEffect(() => () => clearTimeout(timer.current), [])

  const later = (on: boolean) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNear(on), on ? OPEN_AFTER : SHUT_AFTER)
  }
  const measure = () => {
    const it = list.current
    if (!it) return
    const from = Math.max(0, Math.floor(it.scrollTop / ROW) - 4)
    const to = Math.ceil((it.scrollTop + it.clientHeight) / ROW) + 4
    setRange((old) => (old.from === from && old.to === to ? old : { from, to }))
    if (it.scrollTop + it.clientHeight > it.scrollHeight - 400) void reachEnd()
  }

  useLayoutEffect(() => {
    const it = list.current
    if (!it || at < 0) return
    const top = at * ROW
    if (top < it.scrollTop) it.scrollTop = Math.max(0, top - ROW)
    else if (top + ROW > it.scrollTop + it.clientHeight)
      it.scrollTop = top + ROW * 2 - it.clientHeight
    measure()
  }, [at, open])

  useEffect(() => {
    const it = list.current
    if (!it) return
    const watch = new ResizeObserver(measure)
    watch.observe(it)
    return () => watch.disconnect()
  }, [])

  return (
    <>
      {!docked && (
        <div
          className="beside-edge"
          data-open={open || undefined}
          aria-hidden
          onPointerEnter={() => later(true)}
          onPointerLeave={() => later(false)}
          onClick={() => setNear(true)}
        >
          <i />
        </div>
      )}
      <aside
        ref={box}
        className="beside"
        aria-label="Other mails"
        data-open={open || undefined}
        data-docked={docked || undefined}
        inert={!open}
        onPointerEnter={() => later(true)}
        onPointerLeave={() => later(false)}
      >
        <header>
          <strong>{view.kind === 'search' ? 'Results' : (here?.label ?? 'Mails')}</strong>
          <small>{count(total)}</small>
          <IconButton
            icon="sidebar"
            label={kept ? 'Only show on hover  B' : 'Keep open  B'}
            aria-pressed={kept}
            onClick={toggleBeside}
          />
        </header>
        <div className="beside-list" ref={list} onScroll={measure}>
          <div style={{ height: rows.length * ROW }}>
            <Trail />
            {at >= 0 && <i className="beside-here" style={{ top: at * ROW }} />}
            {rows.slice(range.from, range.to).map((row, n) => (
              <Line key={row.id} row={row} index={range.from + n} current={range.from + n === at} />
            ))}
          </div>
          {!rows.length && (
            <p>
              <Icon name="mail-open" size={18} />
              Nothing else in here
            </p>
          )}
        </div>
      </aside>
    </>
  )
}
