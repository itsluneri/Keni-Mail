import './controls.css'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react'
import { Glides } from './glides.tsx'
import { atButton, Menu, type At, type Content } from './menu.tsx'
import { handOver, morph, takeOver } from './morph.ts'
import { FADE, MOVE, rise, scrollTo } from './motion.ts'
import { Sign } from './signs.tsx'

/** Keeps what was there until nobody sees it any more. */
export function useLinger<T>(now: T | undefined, time: number = FADE.duration) {
  const [last, setLast] = useState(now)
  if (now !== undefined && now !== last) setLast(now)
  useEffect(() => {
    if (now !== undefined) return
    const done = setTimeout(() => setLast(undefined), time)
    return () => clearTimeout(done)
  }, [now === undefined])
  return now ?? last
}

/** Words of which one is on. The card behind it glides over from the last one. */
export function Track({ className = '', ...rest }: HTMLAttributes<HTMLElement>) {
  const box = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const look = () => {
      const it = box.current
      if (!it) return
      const on = it.querySelector<HTMLElement>('[aria-current], [aria-checked="true"]')
      it.style.setProperty('--on', on ? '1' : '0')
      if (!on) return
      let [x, y] = [0, 0]
      for (
        let one: HTMLElement | null = on;
        one && one !== it;
        one = one.offsetParent as HTMLElement
      ) {
        x += one.offsetLeft
        y += one.offsetTop
      }
      it.style.setProperty('--on-left', `${x}px`)
      it.style.setProperty('--on-top', `${y}px`)
      it.style.setProperty('--on-wide', `${on.offsetWidth}px`)
      it.style.setProperty('--on-tall', `${on.offsetHeight}px`)
      if (it.dataset.there !== undefined) return
      // The first time the card is just there. Only from then on it glides.
      void getComputedStyle(it, '::before').width
      it.dataset.there = ''
    }
    look()
    // Words get their real width only once their font is there.
    if (document.fonts.status !== 'loaded') void document.fonts.ready.then(look)
  })
  return <nav ref={box} className={`glider ${className}`} {...rest} />
}

/** One of a few, side by side. */
export function Choice<T extends string | number>(props: {
  label: string
  value: T
  of: readonly (readonly [T, string])[]
  change: (value: T) => void
}) {
  return (
    <Track className="choice" role="radiogroup" aria-label={props.label}>
      {props.of.map(([one, name]) => (
        <button
          key={String(one)}
          type="button"
          role="radio"
          aria-checked={one === props.value}
          onClick={() => props.change(one)}
        >
          {name}
        </button>
      ))}
    </Track>
  )
}

export function Switch(props: { label: string; on: boolean; change: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      className="switch"
      aria-label={props.label}
      aria-checked={props.on}
      onClick={() => props.change(!props.on)}
    >
      <i />
    </button>
  )
}

/** Scrolls while something opens, so far that all of it can be seen, but never past where it begins. */
function showAll(from: Element, to: Element) {
  const room = from.closest('.paper')
  if (!room) return
  const { top, bottom } = room.getBoundingClientRect()
  // It can go on below the edge that one sees.
  const hidden = parseFloat(getComputedStyle(room).scrollPaddingBottom) || 0
  const below = to.getBoundingClientRect().bottom + 14 - (bottom - hidden)
  const above = from.getBoundingClientRect().top - top - 58
  if (below > 0) scrollTo(room, room.scrollTop + Math.max(0, Math.min(below, above)))
}

/** Scrolls so far that all of something can be seen, in the same moment in which it opens. */
export function useView(what: () => Element | null | undefined, when: unknown) {
  useLayoutEffect(() => {
    const it = when ? what() : undefined
    if (it) showAll(it, it)
  }, [when])
}

/** One thing one can decide. */
export function Line(props: {
  label: ReactNode
  note?: ReactNode
  first?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="pref">
      {props.first}
      <span className="pref-text">
        {props.label}
        {props.note && <small>{props.note}</small>}
      </span>
      {props.children}
    </div>
  )
}

/** Something with more to it. That opens right below, there are no pages behind pages. */
export function Way(props: {
  label: ReactNode
  note?: ReactNode
  first?: ReactNode
  open: boolean
  turn: () => void
  /** Says when something in it comes or goes. */
  of?: unknown
  children: ReactNode
}) {
  const line = useRef<HTMLButtonElement>(null)
  const inside = useRef<HTMLElement>(null)
  const last = useRef<HTMLElement>(null)
  // What opens comes into view, as much of it as there is room for.
  useLayoutEffect(() => {
    if (!props.open || !inside.current) return
    showAll(line.current!, inside.current)
    rise(inside.current, last.current)
    last.current = inside.current
  }, [props.open])
  return (
    <>
      <button
        ref={line}
        type="button"
        className="pref way"
        aria-expanded={props.open}
        onClick={props.turn}
      >
        {props.first}
        <span className="pref-text">{props.label}</span>
        {props.note !== undefined && <small>{props.note}</small>}
        <Sign name="chevron-down" size={14} />
      </button>
      {props.open && (
        <Glides box={inside} className="inside" data-rises="" of={props.of}>
          {props.children}
        </Glides>
      )}
    </>
  )
}

export function Field(props: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{props.label}</span>
      {props.children}
    </label>
  )
}

/** A button that says what is chosen, and opens a menu with everything else. */
export function Pick(props: { label: string; now: ReactNode; content: Content }) {
  const [menu, setMenu] = useState<{ at: At; away?: boolean }>()
  return (
    <>
      <button
        type="button"
        className="pill pick"
        aria-label={props.label}
        aria-expanded={!!menu && !menu.away}
        onClick={(e) =>
          setMenu(menu && !menu.away ? { ...menu, away: true } : { at: atButton(e.currentTarget) })
        }
      >
        {props.now}
        <Sign name="chevron-down" size={12} />
      </button>
      {menu && (
        <Menu
          label={props.label}
          at={menu.at}
          away={!!menu.away}
          content={props.content}
          onClose={() => setMenu(undefined)}
        />
      )}
    </>
  )
}

/** The page behind a dialog doesn't answer, and what had the cursor there gets it back. When one dialog turns into
    the next, all of that stays as it is: to let go of the page and take it again would work out every mail on it
    twice, right when things start to move. */
const PAGE = '#root > :is(.row, .drawer, .card)'
let dialogs = 0
let behind: { last: Element | null } | undefined
function letGo() {
  const held = behind
  behind = undefined
  for (const one of document.querySelectorAll<HTMLElement>(PAGE)) one.inert = false
  if (held?.last instanceof HTMLElement) held.last.focus({ preventScroll: true })
}

/** Stands in the middle of the window until one is done with it. If another one comes instead, the card stays and
    turns into that one. */
export function Dialog(props: {
  label: string
  wide: number
  /** Always this high, so nothing jumps from one page to the next. Else it is as high as what stands in it. */
  tall?: number
  /** It only fades out any more. */
  gone: boolean
  close: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLElement>(null)
  const inside = useRef<HTMLDivElement>(null)
  const now = useRef(props)
  useLayoutEffect(() => {
    now.current = props
  })
  useLayoutEffect(() => {
    const [it, within] = [box.current!, inside.current!]
    const from = takeOver()
    if (from) {
      // It is there already, so it doesn't have to come in.
      for (const run of it.getAnimations()) run.cancel()
      morph(from, { box: it, inside: within, card: it, ground: it, middle: true })
    }
    dialogs++
    behind ??= { last: document.activeElement }
    const first = it.querySelector<HTMLElement>('[data-first]')
    ;(first ?? it).focus({ preventScroll: true })
    // The keys stay in here for as long as it is there.
    for (const one of document.querySelectorAll<HTMLElement>(PAGE)) one.inert = true
    return () => {
      if (!now.current.gone) handOver(it, within)
      dialogs--
      // The next one comes in the same moment, or not at all.
      queueMicrotask(() => !dialogs && behind && letGo())
    }
  }, [])
  // Escape also works when nothing in it has the cursor.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('.menu:not([inert])')) return
      e.preventDefault()
      now.current.close()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  return (
    <section
      ref={box}
      className="dialog"
      role="dialog"
      aria-modal
      aria-label={props.label}
      tabIndex={-1}
      inert={props.gone}
      data-there={!props.gone || undefined}
      style={
        {
          '--wide': `${props.wide}px`,
          ...(props.tall && { '--tall': `${props.tall}px` }),
        } as CSSProperties
      }
    >
      <div ref={inside} className="dialog-in">
        {props.children}
      </div>
    </section>
  )
}

/** Something at the side of the page. It pushes the page away when it comes, and gives the room back when it goes. */
export function Drawer(props: { open: boolean; className: string; children: ReactNode }) {
  const { open } = props
  const there = useLinger(open || undefined, MOVE.duration)
  // When the page opens with it, it is just there.
  const [born, setBorn] = useState(open)
  if (born && !open) setBorn(false)
  if (!there) return null
  return (
    <div
      className={`drawer ${props.className}`}
      inert={!open}
      data-open={open || undefined}
      data-born={born || undefined}
    >
      {props.children}
    </div>
  )
}

/** Each layer adds a little more blur to the one before it. It lies at the bottom, or with `top` at the top. */
export const PaperBlur = ({ top }: { top?: boolean }) => (
  <div className="paper-blur" data-top={top || undefined} aria-hidden>
    {[0.016, 0.061, 0.126, 0.207, 0.3, 0.405, 0.519, 0.643].map((weight, i) => (
      <i key={i} style={{ '--start': `${i * 9}px`, '--weight': weight } as CSSProperties} />
    ))}
  </div>
)

/** Where something runs out at the bottom it gets soft, in two steps, so nobody sees where that begins. */
export const FootBlur = () => (
  <div className="foot-blur" aria-hidden>
    <i />
    <i />
  </div>
)
