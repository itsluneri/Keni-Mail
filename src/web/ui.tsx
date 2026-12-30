import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { day as dayName, choices, FIRST_DAY, when } from './format.ts'
import { Icon, type IconName } from './icons.tsx'
import { Glide, Slides, useLeave } from './motion.tsx'
import { keysOf, tip } from './Tip.tsx'

export function IconButton({
  icon,
  label,
  children,
  ...rest
}: { icon?: IconName; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label.split('  ')[0]}
      data-icon={icon}
      {...tip(label)}
      {...rest}
    >
      {icon ? <Icon name={icon} /> : children}
    </button>
  )
}

const open = new Map<string, number>()

/** Notes on the page that something is open, for styles far away from it. Returns how to undo it. */
function mark(what: 'popover' | 'suggest') {
  const count = (by: number) => {
    open.set(what, (open.get(what) ?? 0) + by)
    document.documentElement.toggleAttribute(`data-${what}`, !!open.get(what))
  }
  count(1)
  return () => count(-1)
}

const GAP = 8
const between = (low: number, it: number, high: number) => Math.max(low, Math.min(it, high))

type Point = { x: number; y: number }

export function Popover({
  anchor,
  onClose,
  tray,
  stay,
  keep,
  over,
  fit,
  children,
}: {
  anchor: HTMLElement | { x: number; y: number }
  onClose(): void
  over?: boolean | undefined
  tray?: ReactNode
  stay?: boolean
  keep?: boolean
  fit?: unknown
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useLeave(box)
  const [place, setPlace] = useState<{
    left: number
    top: number | undefined
    bottom: number | undefined
    cap: number | undefined
    /** Where the middle of its button is, seen from its left edge. It grows from there. */
    from: number
    again: boolean
  } | null>(null)

  useLayoutEffect(() => {
    const it = box.current
    if (!it) return
    const button = anchor instanceof HTMLElement && (anchor.querySelector('button') ?? anchor)
    const at = button
      ? button.getBoundingClientRect()
      : new DOMRect((anchor as Point).x, (anchor as Point).y, 0, 0)
    // A page that is still sliding in hasn't got its full height yet.
    const slides = it.querySelector<HTMLElement>('.slides')
    const slide = slides?.firstElementChild
    const late =
      slides && slide instanceof HTMLElement ? slide.offsetHeight - slides.offsetHeight : 0
    const height = it.offsetHeight + late
    const wider =
      slides && slide instanceof HTMLElement ? slide.offsetWidth - slides.offsetWidth : 0
    const width = it.offsetWidth + wider
    // Under a button it hangs in the middle. For a spot it starts where you clicked.
    const middle = at.left + at.width / 2
    const left = button ? middle - width / 2 : at.left - 6
    const foot = at.bottom + (button ? GAP : 6)
    const head = at.top - (button ? GAP : 6)
    const up = foot + height > innerHeight - 8 && head - height > 8
    const below = innerHeight - foot - 8
    const cap = up ? head - 8 : button && below > 260 ? below : undefined
    const x = Math.round(between(8, left, Math.max(8, innerWidth - width - 8)))
    setPlace((old) => ({
      left: x,
      top: up ? undefined : cap ? foot : between(8, foot, Math.max(8, innerHeight - height - 8)),
      bottom: up ? innerHeight - head : undefined,
      cap,
      from: middle - x,
      again: !!old,
    }))
  }, [anchor, fit])

  useEffect(() => {
    const down = (event: PointerEvent) => {
      const to = event.target as Element
      if (to.closest('.suggest')) return
      if (box.current?.contains(to)) return
      if (!over && to.closest('.popover[data-over]')) return
      if (mine(to)) return
      onClose()
      if (event.button || !to.closest('.rows, .message, .related')) return
      event.stopPropagation()
      event.preventDefault()
      const swallow = (click: Event) => {
        click.stopPropagation()
        click.preventDefault()
      }
      addEventListener('click', swallow, { capture: true, once: true })
      const done = () => setTimeout(() => removeEventListener('click', swallow, { capture: true }))
      addEventListener('pointerup', done, { capture: true, once: true })
    }
    const inFrame = () =>
      setTimeout(() => document.activeElement instanceof HTMLIFrameElement && onClose())
    // A tab goes somewhere when you click it. Any other button only closes what it opened.
    const mine = (to: Node) =>
      anchor instanceof HTMLElement &&
      anchor.contains(to) &&
      !anchor.matches('.account, .tab, .side-row')
    const again = (event: globalThis.MouseEvent) => {
      if (!mine(event.target as Node)) return
      event.stopPropagation()
      event.preventDefault()
      onClose()
    }
    const key = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') return walk(event)
      if (event.key !== 'Escape' || document.querySelector('.suggest:not([data-leaving])')) return
      if (!over && document.querySelector('.popover[data-over]:not([data-leaving])')) return
      event.stopPropagation()
      event.preventDefault()
      onClose()
    }
    const walk = (event: KeyboardEvent) => {
      const at = event.target as Element
      if (at.closest?.('input, textarea, select, [contenteditable=true], .calendar')) return
      if (!over && document.querySelector('.popover[data-over]:not([data-leaving])')) return
      const list = [
        ...(box.current?.querySelectorAll<HTMLElement>('.menu-item:not(:disabled)') ?? []),
      ]
      if (!list.length) return
      event.stopPropagation()
      event.preventDefault()
      const now = list.indexOf(document.activeElement as HTMLElement)
      const by = event.key === 'ArrowDown' ? 1 : -1
      list[now < 0 && by < 0 ? list.length - 1 : (now + by + list.length) % list.length]?.focus()
    }
    addEventListener('pointerdown', down, true)
    addEventListener('click', again, true)
    addEventListener('keydown', key, true)
    addEventListener('blur', stay ? inFrame : onClose)
    return () => {
      removeEventListener('pointerdown', down, true)
      removeEventListener('click', again, true)
      removeEventListener('keydown', key, true)
      removeEventListener('blur', stay ? inFrame : onClose)
    }
  }, [anchor, onClose, stay, over])

  useEffect(() => mark('popover'), [])

  // Goes back to where you were typing, unless something else took over.
  useEffect(() => {
    const before = document.activeElement
    const spot = getSelection()
    const range =
      spot?.rangeCount && before instanceof HTMLElement && before.isContentEditable
        ? spot.getRangeAt(0).cloneRange()
        : null
    return () => {
      const now = document.activeElement
      if (now && now !== document.body && !now.closest('.popover')) return
      if (!(before instanceof HTMLElement) || !before.isConnected) return
      before.focus({ preventScroll: true })
      if (!range) return
      spot?.removeAllRanges()
      spot?.addRange(range)
    }
  }, [])

  return createPortal(
    <div
      ref={box}
      className="popover"
      data-over={over || undefined}
      onMouseDown={keep ? (event) => event.preventDefault() : undefined}
      data-up={place?.bottom !== undefined || undefined}
      data-capped={place?.cap ? '' : undefined}
      data-again={place?.again || undefined}
      style={
        place
          ? ({
              left: place.left,
              top: place.top,
              bottom: place.bottom,
              maxHeight: place.cap,
              '--from': `${place.from}px`,
            } as CSSProperties)
          : { left: 0, top: 0, opacity: 0 }
      }
    >
      <div className="float-card">{children}</div>
      {tray && <div className="float-tray">{tray}</div>}
    </div>,
    document.body,
  )
}

export function Suggest({
  anchor,
  children,
}: {
  anchor: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useLeave(box, { pinned: true })
  const [place, setPlace] = useState({ left: 0, top: 0, width: 0, height: 0, up: false })
  const fit = () => {
    const it = box.current
    const at = anchor.current?.getBoundingClientRect()
    if (!it || !at) return
    const wide = Math.max(288, Math.min(at.width + 8, 420))
    const left = at.left - 4
    const foot = at.bottom
    const below = innerHeight - foot - 14
    const above = at.top - 16
    const tall = it.scrollHeight
    const up = tall > below && above > below
    const height = Math.min(tall, up ? above : below)
    const next = {
      left: Math.max(8, Math.min(left, innerWidth - wide - 16)),
      top: up ? at.top - 4 - height : foot + 2,
      width: wide,
      height,
      up,
    }
    setPlace((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
  }
  const latest = useRef(fit)
  latest.current = fit
  useEffect(() => mark('suggest'), [])
  useLayoutEffect(fit)
  useLayoutEffect(() => {
    const again = () => latest.current()
    addEventListener('resize', again)
    addEventListener('scroll', again, true)
    return () => {
      removeEventListener('resize', again)
      removeEventListener('scroll', again, true)
    }
  }, [])
  useEffect(() => {
    box.current?.querySelector('[data-current]')?.scrollIntoView({ block: 'nearest' })
  })
  return createPortal(
    <div
      ref={box}
      className="suggest"
      data-up={place.up || undefined}
      style={{
        left: place.left,
        top: place.top,
        width: place.width || undefined,
        maxHeight: place.height || undefined,
      }}
    >
      {children}
    </div>,
    document.body,
  )
}

// The menu can disappear or change under the second click of a double-click.
function preventClickThrough() {
  window.addEventListener(
    'click',
    (event) => {
      if (event.detail < 2) return
      event.stopPropagation()
      event.preventDefault()
    },
    { capture: true, once: true, signal: AbortSignal.timeout(600) },
  )
}

export type MenuItem =
  | {
      label: string
      hint?: string
      icon?: IconName
      danger?: boolean
      current?: boolean
      color?: string
      /** Leads to another page of the same panel. */
      into?: boolean
      submenu?: { label: string; additional: number; open(): void }
      preventClickThrough?: boolean
      checked?: boolean
      disabled?: boolean
      edit?(at: { x: number; y: number }): void
      run(): void
    }
  | { title: string }
  | 'line'

export function MenuPart({ items, onClose }: { items: MenuItem[]; onClose(): void }) {
  return (
    <div className="menu" role="menu">
      {items.map((item) => {
        if (item === 'line') return null
        if ('title' in item)
          return (
            <p key={item.title} className="menu-title">
              {item.title}
            </p>
          )
        const more = (event: MouseEvent) => {
          if (!item.edit) return
          event.preventDefault()
          event.stopPropagation()
          item.edit({ x: event.clientX, y: event.clientY })
        }
        return (
          <div key={`${item.label} ${item.hint}`} className="menu-line" onContextMenu={more}>
            <button
              type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={item.checked}
              disabled={item.disabled}
              className={item.danger ? 'menu-item danger' : 'menu-item'}
              aria-current={item.current || undefined}
              data-color={item.color || undefined}
              onClick={() => {
                if (item.preventClickThrough) preventClickThrough()
                if (item.checked === undefined && !item.into) onClose()
                item.run()
              }}
            >
              {item.checked !== undefined && (
                <i className={item.checked ? 'tick on' : 'tick'}>
                  {item.checked && <Icon name="check" size={12} bold />}
                </i>
              )}
              {item.icon && <Icon name={item.icon} size={16} />}
              <span>{item.label}</span>
              {item.hint && <small>{keysOf(item.hint)}</small>}
              {item.current && <Icon name="check" size={14} className="chosen" />}
            </button>
            {item.submenu && (
              <button
                type="button"
                className="menu-more submenu"
                aria-label={item.submenu.label}
                aria-haspopup="menu"
                onClick={() => {
                  preventClickThrough()
                  onClose()
                  item.submenu?.open()
                }}
              >
                +{item.submenu.additional}
                <svg
                  width="5"
                  height="10"
                  viewBox="0 0 5 10"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M.7 1.4 4.3 5 .7 8.6" />
                </svg>
              </button>
            )}
            {item.edit && (
              <button
                type="button"
                className="menu-more"
                aria-label={`Options for ${item.label}`}
                onClick={more}
              >
                <Icon name="more" size={16} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function Menu({
  items,
  onClose,
  head,
  ...rest
}: {
  items: MenuItem[]
  head?: ReactNode
  onClose(): void
  anchor: HTMLElement | { x: number; y: number }
  keep?: boolean
  over?: boolean | undefined
}) {
  const line = items.indexOf('line')
  const part = (list: MenuItem[]) => <MenuPart items={list} onClose={onClose} />
  return (
    <Popover onClose={onClose} tray={line >= 0 && part(items.slice(line))} {...rest}>
      {head}
      {part(line >= 0 ? items.slice(0, line) : items)}
    </Popover>
  )
}

const DAYS = Array.from({ length: 7 }, (_, n) =>
  new Intl.DateTimeFormat('en', { weekday: 'short' })
    .format(new Date(2024, 0, FIRST_DAY + n))
    .slice(0, 2),
)
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** `onMove` is for the arrow keys, if a day isn’t picked just by getting there. */
function Calendar({
  value,
  onChange,
  onMove = onChange,
}: {
  value: Date
  onChange(day: Date): void
  onMove?(day: Date): void
}) {
  const [shown, setShown] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1))
  const today = new Date(new Date().setHours(0, 0, 0, 0))
  const year = shown.getFullYear()
  const month = shown.getMonth()
  const blank = (shown.getDay() - (FIRST_DAY % 7) + 7) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const turn = (by: number) => setShown(new Date(year, month + by, 1))
  const grid = useRef<HTMLDivElement>(null)
  const chosen = value.toDateString()
  useEffect(() => {
    grid.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
  }, [chosen])
  const choose = (day: Date, say = onChange) => {
    if (day < today) return
    setShown(new Date(day.getFullYear(), day.getMonth(), 1))
    say(day)
  }
  return (
    <div className="calendar">
      <header>
        <strong>
          {new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(shown)}
        </strong>
        <IconButton
          icon="arrow-left"
          label="Month before"
          disabled={shown <= today}
          onClick={() => turn(-1)}
        />
        <IconButton icon="arrow-right" label="Next month" onClick={() => turn(1)} />
      </header>
      <div
        ref={grid}
        className="days"
        onKeyDown={(event) => {
          const by = STEPS[event.key]
          if (!by) return
          event.preventDefault()
          choose(new Date(value.getFullYear(), value.getMonth(), value.getDate() + by), onMove)
        }}
      >
        {DAYS.map((name) => (
          <small key={name}>{name}</small>
        ))}
        {Array.from({ length: days }, (_, n) => {
          const day = new Date(year, month, n + 1)
          const on = day.toDateString() === value.toDateString()
          return (
            <button
              key={`${month}-${n}`}
              type="button"
              tabIndex={on ? 0 : -1}
              style={n ? undefined : { gridColumnStart: blank + 1 }}
              aria-pressed={on}
              data-today={day.getTime() === today.getTime() || undefined}
              disabled={day < today}
              onClick={() => choose(day)}
            >
              {n + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function WhenMenu({
  title,
  onPick,
  onClose,
  extra,
  ...rest
}: {
  title: string
  onPick(at: number): void
  onClose(): void
  extra?: { label: string; run(): void }
  anchor: HTMLElement
}) {
  const options = choices()
  const [own, setOwn] = useState(false)
  const [day, setDay] = useState(() => new Date(options.at(-1)?.at ?? Date.now()))
  const [clock, setClock] = useState('08:00')
  const [hour = 0, minute = 0] = clock.split(':').map(Number)
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime()
  const pick = (value: number) => {
    onClose()
    onPick(value)
  }
  const tray = own ? (
    <form
      className="when-custom"
      onSubmit={(event) => {
        event.preventDefault()
        if (at > Date.now()) pick(at)
      }}
    >
      <span>{when(at).replace(/ at .*/, '')} at</span>
      <input
        type="time"
        required
        aria-label="Time"
        value={clock}
        onChange={(event) => setClock(event.target.value)}
      />
      <button type="submit" className="primary" disabled={!clock || !(at > Date.now())}>
        Set
      </button>
    </form>
  ) : (
    <div className="menu">
      <button type="button" className="menu-item" onClick={() => setOwn(true)}>
        <span>Pick a day</span>
      </button>
    </div>
  )
  return (
    <Popover onClose={onClose} tray={tray} fit={own} {...rest}>
      <Slides page={own ? 'day' : 'list'} depth={own ? 1 : 0}>
        {own ? (
          <Calendar value={day} onChange={setDay} />
        ) : (
          <div className="menu when">
            <p className="menu-title">{title}</p>
            {options.map((one) => (
              <button
                key={one.label}
                type="button"
                className="menu-item"
                onClick={() => pick(one.at)}
              >
                <span>{one.label}</span>
                <small>{one.hint}</small>
              </button>
            ))}
            {extra && (
              <button
                type="button"
                className="menu-item"
                onClick={() => {
                  onClose()
                  extra.run()
                }}
              >
                <span>{extra.label}</span>
              </button>
            )}
          </div>
        )}
      </Slides>
    </Popover>
  )
}

export function Switch({
  on,
  label,
  onChange,
}: {
  on: boolean
  label: string
  onChange(on: boolean): void
}) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
    >
      <i />
    </button>
  )
}

function Days({ value, onPick }: { value: number; onPick(at: number): void }) {
  const [day, setDay] = useState(() => new Date(value || Date.now()))
  return <Calendar value={day} onMove={setDay} onChange={(at) => onPick(at.getTime())} />
}

/** A day in a menu. `none` is what it says without one, and then there can be none. */
export function DayPick({
  value,
  none = '',
  label,
  onChange,
}: {
  value: number
  none?: string
  label: string
  onChange(day: number): void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const said = value ? dayName(value) : none
  const pick = (at: number) => {
    setOpen(false)
    onChange(at)
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className="pick"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${said}`}
        onClick={() => setOpen(!open)}
      >
        <span>{said}</span>
        <Icon name="chevron-down" size={14} />
      </button>
      {open && button.current && (
        <Popover
          anchor={button.current}
          over
          onClose={() => setOpen(false)}
          tray={
            none &&
            value > 0 && (
              <div className="menu">
                <button type="button" className="menu-item" onClick={() => pick(0)}>
                  <span>{none}</span>
                </button>
              </div>
            )
          }
        >
          <Days value={value} onPick={pick} />
        </Popover>
      )}
    </>
  )
}

export type Choose<T> = {
  value: T
  label: string
  hint?: string
  icon?: IconName
  color?: string
}

/** One of many, in a menu. */
export function Pick<T extends string | number>({
  value,
  options,
  label,
  onChange,
}: {
  value: T
  options: Choose<T>[]
  label: string
  onChange(value: T): void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const now = options.find((one) => one.value === value)
  return (
    <>
      <button
        ref={button}
        type="button"
        className="pick"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${now?.label ?? 'Gone'}`}
        onClick={() => setOpen(!open)}
      >
        {now?.icon && <Icon name={now.icon} size={14} data-color={now.color || undefined} />}
        <span>{now?.label ?? 'Gone, pick another'}</span>
        <Icon name="chevron-down" size={14} />
      </button>
      {open && button.current && (
        <Menu
          anchor={button.current}
          over
          onClose={() => setOpen(false)}
          items={options.map((one) => ({
            label: one.label,
            ...(one.hint ? { hint: one.hint } : {}),
            ...(one.icon ? { icon: one.icon } : {}),
            ...(one.color ? { color: one.color } : {}),
            current: one.value === value,
            run: () => onChange(one.value),
          }))}
        />
      )}
    </>
  )
}

export function Choice<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: [T, string][]
  onChange(value: T): void
  label: string
}) {
  return (
    <div className="choice" role="radiogroup" aria-label={label}>
      <Glide />
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={key === value}
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
