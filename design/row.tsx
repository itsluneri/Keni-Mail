import './row.css'
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { Glides } from './glides.tsx'
import { ui } from './desk.ts'
import { BOXES, boxOf, ROW } from './menus.ts'
import { still, TOUCH } from './motion.ts'
import { settings } from './settings.ts'
import { Sign } from './signs.tsx'

const same = (a: string[], b: string[]) => a.join('\n') === b.join('\n')

/** Where a card would stand if its middle were here: behind all that are above it, or left of it in the same line. */
function placeAt(box: HTMLElement, held: HTMLElement, x: number, y: number) {
  let at = 0
  for (const one of box.children as HTMLCollectionOf<HTMLElement>) {
    if (one === held || one.dataset.goes !== undefined) continue
    const top = one.offsetTop
    if (y > top + one.offsetHeight + 3) at++
    else if (y >= top - 3 && x > one.offsetLeft + one.offsetWidth / 2) at++
  }
  return at
}

/** One that somebody has made can be changed right from here. */
const Edits = ({ of, name }: { of: number | undefined; name: string }) =>
  of !== undefined && (
    <button
      type="button"
      className="box-off"
      aria-label={`Edit ${name}`}
      onClick={() => ui.save({ panel: { name: 'box', id: of, back: true } })}
    >
      <Sign name="sliders" size={13} />
    </button>
  )

/** Which mailboxes stand in the row, and in which order. It looks like the row, and one drags them like there. */
export function RowPane({ show }: { show: boolean }) {
  const { row, folders, layout, customs } = settings.use()
  const all = [
    ...BOXES,
    ...customs.map(({ name }) => name),
    ...folders.map(({ name }) => name).filter(Boolean),
  ]
  const chosen = row.filter((name) => all.includes(name))
  const [order, setOrder] = useState<string[]>()
  const [held, setHeld] = useState<string>()
  const pane = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLElement>(null)
  const now = order ?? chosen
  const rest = all.filter((name) => !now.includes(name))
  const save = (next: string[]) => settings.save({ row: next })
  // Before anything moves, or it would only get here when the rest is on its way already.
  useLayoutEffect(() => {
    if (show) pane.current!.scrollIntoView({ block: 'center' })
  }, [show])

  /** After one has moved with the keys, the same one still has the cursor. */
  const focus = useRef<string>(undefined)
  useLayoutEffect(() => {
    if (!focus.current) return
    box
      .current!.querySelector<HTMLElement>(`[data-name="${CSS.escape(focus.current)}"] > button`)
      ?.focus()
    focus.current = undefined
  })

  const pickUp = (name: string) => (down: PointerEvent<HTMLElement>) => {
    if (down.button || (down.target as Element).closest('.box-off')) return
    const chip = down.currentTarget
    const room = box.current!
    const start = { x: down.clientX, y: down.clientY }
    const from = { x: chip.offsetLeft, y: chip.offsetTop }
    let next = chosen
    let lifted = false
    const follow = (e: globalThis.PointerEvent) => {
      const x = from.x + e.clientX - start.x
      const y = from.y + e.clientY - start.y
      const at = placeAt(room, chip, x + chip.offsetWidth / 2, y + chip.offsetHeight / 2)
      const others = chosen.filter((one) => one !== name)
      const moved = others.toSpliced(at, 0, name)
      if (!same(moved, next)) {
        next = moved
        flushSync(() => setOrder(next))
      }
      chip.style.translate = `${x - chip.offsetLeft}px ${y - chip.offsetTop}px`
    }
    const move = (e: globalThis.PointerEvent) => {
      if (!(e.buttons & 1)) return end()
      if (!lifted) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return
        lifted = true
        flushSync(() => setHeld(name))
        document.documentElement.dataset.dragging = 'free'
      }
      follow(e)
    }
    const end = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', end)
      removeEventListener('pointercancel', end)
      if (!lifted) return
      delete document.documentElement.dataset.dragging
      const was = chip.style.translate
      chip.style.translate = ''
      if (!still()) chip.animate({ translate: [was, '0 0'] }, TOUCH)
      flushSync(() => {
        setHeld(undefined)
        setOrder(undefined)
        if (!same(next, chosen)) save(next)
      })
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', end)
  }

  return (
    <div ref={pane} className="row-pane">
      <p className="row-says">
        {layout === 'side' ? 'Stand first on the side' : 'In the row'}
        <small>Drag them to sort</small>
        {!same(chosen, ROW) && (
          <button type="button" className="link" onClick={() => save(ROW)}>
            Reset
          </button>
        )}
      </p>
      <Glides box={box} className="box-cards" of={now.join('\n')}>
        {now.map((name, nth) => (
          <span
            key={name}
            className="box-card"
            data-name={name}
            data-held={held === name ? '' : undefined}
            onPointerDown={pickUp(name)}
          >
            <button
              type="button"
              aria-label={`${name}, number ${nth + 1}. Arrow keys move it`}
              onKeyDown={(e) => {
                const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
                const to = nth + by
                if (!by || to < 0 || to >= chosen.length) return
                e.preventDefault()
                focus.current = name
                save(chosen.filter((one) => one !== name).toSpliced(to, 0, name))
              }}
            >
              <Sign name={boxOf(name).icon} size={16} />
              {name}
            </button>
            <Edits of={customs.find((one) => one.name === name)?.id} name={name} />
            {/* One always stays. */}
            {now.length > 1 && (
              <button
                type="button"
                className="box-off"
                aria-label={`Take ${name} out`}
                onClick={() => save(chosen.filter((one) => one !== name))}
              >
                <Sign name="close" size={12} />
              </button>
            )}
          </span>
        ))}
      </Glides>
      <p className="row-says">
        {layout === 'side' ? 'Stand below them' : 'In the ••• menu'}
        <small>{rest.length ? 'Click one to add it' : 'All of them are in the row'}</small>
      </p>
      <Glides className="box-cards" of={rest.join('\n')}>
        {rest.map((name) => (
          <button
            key={name}
            type="button"
            className="box-card"
            data-rest=""
            aria-label={`Add ${name}`}
            onClick={() => save([...chosen, name])}
          >
            <Sign name={boxOf(name).icon} size={16} />
            {name}
            <Sign name="plus" size={12} />
          </button>
        ))}
      </Glides>
      <div className="row-makes">
        <button
          type="button"
          className="pill"
          onClick={() => ui.save({ panel: { name: 'box', back: true } })}
        >
          <Sign name="plus" size={14} />
          New mailbox
        </button>
        <small>With only the mails you want in there</small>
      </div>
    </div>
  )
}
