import './menu.css'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as Press,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Days } from './days.tsx'
import icon from './keni.png'
import { Mark } from './label.tsx'
import { MakerLogo, type Maker } from './logo.tsx'
import { handOver, morph, takeOver } from './morph.ts'
import { FADE, MOVE } from './motion.ts'
import { Sign, type SignName } from './signs.tsx'

/** One line of a menu. With `more` it opens a list below itself, `on` puts a check behind it. */
export type Item = {
  label: string
  icon?: SignName
  /** Whose logo stands in place of an icon. */
  logo?: Maker
  /** A dot in the color of a label, in place of an icon. `mark` is the icon the label has itself. */
  color?: string
  mark?: string
  /** What the icon turns into with a click. One sees it before the menu goes. */
  turns?: SignName
  /** Gray words right behind the label. */
  note?: string
  /** Gray at the end: a number, a key or what is chosen. */
  hint?: string | number
  /** Whether it is chosen. For what one can turn on and off it is always there. */
  on?: boolean
  /** Something here is new. */
  fresh?: boolean
  /** Stays open after a click. */
  stays?: boolean
  /** Gets the place of the word, for whatever comes out of it. */
  run?: (word: DOMRect) => void
  /** Can be dragged out of the menu. */
  grab?: (e: Press, word: HTMLElement) => void
  more?: Item[]
}

export type Content = {
  /** Keni with its icon on top. */
  head?: boolean
  title?: string
  /** Goes back to the menu it came from. */
  back?: () => void
  /** On the white sheet. */
  sheet: Item[]
  /** On the gray base below it. Only here a line can have a list of its own. */
  base?: Item[]
  /** A calendar above the lines. It gets the moment that was picked. */
  days?: (at: number) => void
  /** Something of its own above the lines. It gets what closes the menu. */
  body?: (close: () => void) => ReactNode
  /** Something to type, like the name of a new folder. */
  ask?: { hint: string; does: string; run: (text: string) => void }
  /** Wider than all others. */
  wide?: number
}

/** Under a button, or where the mouse was. With `up` it stands on that spot. */
export type At = { left: number; top: number; button?: boolean; up?: boolean }

/** The place for the menu of a button. Low in the window there is only room above it. */
export function atButton(button: Element): At {
  const { left, width, top, bottom } = button.getBoundingClientRect()
  const up = bottom > innerHeight - 240
  return { left: left + width / 2, top: up ? top - 6 : bottom + 6, button: true, up }
}

// Unpacked while the page loads, so the first menu doesn't have to wait for it.
const early = new Image()
early.src = icon
void early.decode().catch(() => {})

const ROW = 28
const GAP = 8

/** White sheet on a gray base. The lists in it open in place, everything below them makes room. If another menu
    comes instead of this one, the card stays and turns into that one. */
export function Menu(props: {
  label: string
  at: At
  content: Content
  onClose: () => void
  /** Told to go, because something was dragged out of it. */
  away?: boolean
  /** Drawn once while the page loads, too faint to see, so the first real one doesn't hang. */
  faint?: boolean
}) {
  const { at } = props
  const [open, setOpen] = useState<string>()
  // On its way out it keeps what stood in it, so nothing changes in it while it fades.
  const [leaving, setLeaving] = useState<Content>()
  const [turned, setTurned] = useState<string>()
  const [folded, setFolded] = useState(false)
  const content = leaving ?? props.content
  const [place, setPlace] = useState<{
    left: number
    top: number
    height: number
  }>()
  const menu = useRef<HTMLDivElement>(null)
  const shade = useRef<HTMLDivElement>(null)
  const inside = useRef<HTMLDivElement>(null)
  /** It starts as the menu that was here before. */
  const [swaps, setSwaps] = useState(false)
  const from = useRef<ReturnType<typeof takeOver>>(undefined)
  const leaves = useRef(false)

  useLayoutEffect(() => {
    if (props.faint) return
    from.current = takeOver()
    setSwaps(!!from.current)
    const [card, within] = [shade.current!, inside.current!]
    return () => {
      if (!leaves.current) handOver(card, within)
    }
  }, [])
  useLayoutEffect(() => {
    if (!place || !from.current) return
    morph(from.current, {
      box: menu.current!,
      inside: inside.current!,
      card: shade.current!,
      ground: menu.current!.querySelector<HTMLElement>('.menu-face')!,
    })
    from.current = undefined
  }, [place])

  useLayoutEffect(() => {
    const { offsetWidth: wide, offsetHeight: height } = menu.current!
    const left = at.button ? at.left - wide / 2 : at.left
    const fits = Math.round(Math.min(Math.max(left, GAP), innerWidth - wide - GAP))
    setPlace({
      left: fits,
      top: at.up ? Math.max(GAP, at.top - height) : at.top,
      height,
    })
    if (!props.faint) menu.current!.focus({ preventScroll: true })
  }, [at])

  const now = useRef(content)
  useLayoutEffect(() => {
    now.current = content
    leaves.current = folded || !!leaving || !!props.away
  })
  const close = () => {
    setLeaving(now.current)
    setFolded(true)
  }

  useEffect(() => {
    if (props.away) close()
  }, [props.away])
  // Somebody wants it back while it still fades.
  const shownAt = useRef(at)
  useLayoutEffect(() => {
    if (shownAt.current === at || props.faint) return
    shownAt.current = at
    setLeaving(undefined)
    setFolded(false)
    setTurned(undefined)
  }, [at])

  useEffect(() => {
    if (!turned) return
    const done = setTimeout(() => setFolded(true), MOVE.duration)
    return () => clearTimeout(done)
  }, [turned])
  useEffect(() => {
    if (!folded) return
    const done = setTimeout(props.onClose, FADE.duration)
    return () => clearTimeout(done)
  }, [folded, props.onClose])

  // A click anywhere else closes it. The button it belongs to does that by itself.
  useEffect(() => {
    if (props.faint) return
    const press = (e: PointerEvent) => {
      const target = e.target as Element
      if (!menu.current?.contains(target) && !target.closest('[aria-expanded="true"]')) close()
    }
    addEventListener('pointerdown', press, true)
    addEventListener('blur', close)
    addEventListener('resize', close)
    return () => {
      removeEventListener('pointerdown', press, true)
      removeEventListener('blur', close)
      removeEventListener('resize', close)
    }
  }, [])

  const press = (e: KeyboardEvent) => {
    const lines = Array.from(menu.current!.querySelectorAll('button')).filter(
      (line) => !line.closest('[inert]'),
    )
    const on = lines.indexOf(document.activeElement as HTMLButtonElement)
    const to = {
      ArrowDown: (on + 1) % lines.length,
      ArrowUp: (on <= 0 ? lines.length : on) - 1,
      Home: 0,
      End: lines.length - 1,
    }[e.key]
    if (to !== undefined) {
      e.preventDefault()
      lines[to]!.focus()
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      close()
    }
  }

  const click = (item: Item, line: HTMLElement) => {
    if (leaving) return
    if (item.more) return setOpen(open === item.label ? undefined : item.label)
    item.run?.(line.querySelector('span')!.getBoundingClientRect())
    if (item.stays) setOpen(undefined)
    else if (item.turns) {
      setLeaving(now.current)
      setTurned(item.label)
    } else close()
  }

  // Every list is always there in full size. Closed, it is cut off, and all below it moves up by as much.
  const lists = [...content.sheet, ...(content.base ?? [])].filter((item) => item.more)
  const cuts: Record<string, string> = {}
  let hidden = 0
  lists.forEach((item, i) => {
    const cut = open === item.label ? 0 : item.more!.length * ROW
    cuts[`--list${i + 1}`] = `${cut}px`
    hidden += cut
  })
  // Too low for the window, it slides up as far as it has to.
  const low = place ? place.top + place.height - hidden - (innerHeight - GAP) : 0
  cuts['--low'] = `${Math.max(0, Math.min(low, (place?.top ?? 0) - GAP))}px`

  let above = 0
  const up = () =>
    above
      ? `0 calc(-1 * (${Array.from({ length: above }, (_, i) => `var(--c${i + 1})`).join(' + ')}))`
      : undefined

  const lines = (items: Item[]) =>
    items.map((item) => {
      const line = (
        <Line
          key={item.label}
          item={item}
          open={open === item.label}
          turned={turned === item.label}
          up={up()}
          click={click}
        />
      )
      if (!item.more) return line
      const style = { translate: up(), '--c': `var(--c${++above})` } as CSSProperties
      return [
        line,
        <div
          key={`${item.label} list`}
          className="menu-list"
          style={style}
          inert={open !== item.label}
        >
          {item.more.map((one) => (
            <Line key={one.label} item={one} click={click} />
          ))}
        </div>,
      ]
    })

  // It stands where it is told to in the window, so it can’t be inside of something that has a place itself.
  return createPortal(
    <div
      ref={menu}
      role="menu"
      tabIndex={-1}
      aria-label={props.label}
      className="menu"
      inert={props.faint}
      data-faint={props.faint}
      data-up={at.up || undefined}
      data-button={at.button || undefined}
      data-swap={swaps || undefined}
      data-placing={!place || undefined}
      data-there={(place && !folded) || undefined}
      style={
        {
          left: place?.left,
          top: place?.top,
          ...(content.wide && { width: `min(${content.wide}px, 100vw - 16px)` }),
          ...cuts,
        } as CSSProperties
      }
      onKeyDown={press}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={shade} className="menu-shade" />
      <div className="menu-edge cut">
        <div className="menu-face cut">
          <div ref={inside} className="menu-in">
            <div className="menu-sheet">
              {content.head && (
                <div className="menu-head">
                  <img src={icon} alt="" width={22} height={22} />
                  Keni Mail
                </div>
              )}
              {content.title && (
                <h2>
                  {content.back && (
                    <button
                      type="button"
                      className="menu-back"
                      aria-label="Back"
                      onClick={content.back}
                    >
                      <Sign name="back" size={16} />
                    </button>
                  )}
                  {content.title}
                </h2>
              )}
              {content.days && (
                <Days
                  pick={(day) => {
                    content.days!(day)
                    close()
                  }}
                />
              )}
              {content.body?.(close)}
              {content.ask && (
                <Ask
                  {...content.ask}
                  run={(text) => {
                    content.ask!.run(text)
                    close()
                  }}
                />
              )}
              {lines(content.sheet)}
            </div>
            {!!content.base?.length && <div className="menu-base">{lines(content.base)}</div>}
          </div>
        </div>
      </div>
    </div>,
    document.getElementById('root')!,
  )
}

function Ask({ hint, does, run }: NonNullable<Content['ask']>) {
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => field.current!.focus({ preventScroll: true }), [])
  return (
    <form
      className="menu-ask"
      onSubmit={(e) => {
        e.preventDefault()
        if (text.trim()) run(text.trim())
      }}
    >
      <input
        ref={field}
        aria-label={hint}
        placeholder={hint}
        maxLength={60}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}
      />
      <button type="submit" disabled={!text.trim()}>
        {does}
      </button>
    </form>
  )
}

function Line(props: {
  item: Item
  open?: boolean
  turned?: boolean
  up?: string
  click: (item: Item, line: HTMLElement) => void
}) {
  const { item } = props
  return (
    <button
      type="button"
      role={item.on === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={item.on}
      aria-expanded={item.more ? !!props.open : undefined}
      style={{ translate: props.up }}
      onPointerDown={(e) => item.grab?.(e, e.currentTarget.querySelector('span')!)}
      onClick={(e) => props.click(item, e.currentTarget)}
    >
      {item.logo && <MakerLogo of={item.logo} size={16} />}
      {item.color !== undefined && (
        <Mark color={item.color} {...(item.mark && { icon: item.mark })} />
      )}
      {item.icon && <Sign name={(props.turned && item.turns) || item.icon} size={16} />}
      <span>{item.label}</span>
      {item.note && <small>{item.note}</small>}
      <span className="menu-end">
        {item.fresh && <i className="menu-fresh" role="img" aria-label="New" />}
        {!!item.hint && <small>{item.hint}</small>}
        {item.on !== undefined && (
          <span className="menu-check" data-on={item.on || undefined}>
            <Sign name="check" size={16} />
          </span>
        )}
        {item.more && (
          <svg className="menu-turn" viewBox="0 0 12 12" width={12} height={12} aria-hidden>
            <path d="m3 4.5 3 3 3-3" />
          </svg>
        )}
      </span>
    </button>
  )
}
