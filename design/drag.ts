import { flushSync } from 'react-dom'

export type Kind = 'account' | 'box'

/** What is being dragged and where it would land. Without a place it isn't over the row. */
export type Held = { kind: Kind; name: string; at?: number; into?: boolean }

/** Sets off right away and stops softly, so everything keeps up with the hand. */
export const FOLLOW = { duration: 260, easing: 'cubic-bezier(0.2, 0, 0, 1)' }

const TAB = 30
const GAP = 4

/** Everything on the page is in here, so what floats can also go below something. */
const page = () => document.getElementById('root')!

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** A tab where a word stood, so the word itself doesn't jump when it turns into one. */
export const around = (word: DOMRect) =>
  new DOMRect(word.left - 12, word.top + word.height / 2 - TAB / 2, word.width + 24, TAB)

/** Where something will stand once it has stopped moving. */
function rest(what: HTMLElement) {
  const box = what.getBoundingClientRect()
  const [x = 0, y = 0] = getComputedStyle(what)
    .translate.split(' ')
    .map((n) => parseFloat(n) || 0)
  return { x: box.left + box.width / 2 - x, y: box.top + box.height / 2 - y }
}

/** Past the ends it gives way a little and then holds. */
const between = (x: number, first: number, last: number) => {
  const past = x < first ? x - first : Math.max(0, x - last)
  return x - past + Math.sign(past) * 12 * (1 - Math.exp(-Math.abs(past) / 60))
}

/** Picks something up after the mouse has moved a little. Before that it is still a click. */
export function grab(
  down: PointerEvent,
  o: {
    kind: Kind
    name: string
    /** The tab itself, or the word in a menu. */
    from: HTMLElement
    /** The menu it comes out of. It stays open until the mouse has left it. */
    menu?: HTMLElement
    /** It is the one that is open. */
    on: boolean
    nav: HTMLElement
    /** The names between which it can stand, and where it stood. The first few never move. */
    others: string[]
    home?: number
    fixed: number
    /** The three dots, if it may go in there. */
    dots?: HTMLElement
    leave: () => void
    show: (held: Held) => void
    drop: (held: Held) => void
    done: () => void
  },
) {
  if (down.button !== 0) return
  const { nav, dots, menu } = o
  const line = menu && o.from.closest('button')
  const box = menu ? around(o.from.getBoundingClientRect()) : o.from.getBoundingClientRect()
  const wide = new Map(
    Array.from(nav.children as HTMLCollectionOf<HTMLElement>, (tab) => [
      tab.dataset.name,
      tab.offsetWidth,
    ]),
  )
  const home: Held = {
    kind: o.kind,
    name: o.name,
    ...(o.home !== undefined && { at: o.home }),
  }
  let held = home
  let ghost: HTMLElement | undefined
  let inside = !!menu
  let counts = false
  let mouse = { x: down.clientX, y: down.clientY }
  // Counted from where it was lifted, so it doesn't jump by the pixels before that.
  let start = mouse
  let spot = { left: box.left, top: box.top }
  let frame = 0
  let time = 0
  // Everything in the row becomes a picture of its own while the button is down, so moving it is cheap.
  nav.parentElement!.dataset.ready = ''

  /** Where it would stand in each place. They don't depend on where it is now, so nothing flickers. */
  const places = () => {
    let left = nav.getBoundingClientRect().left - nav.scrollLeft
    return [...o.others, ''].map((name) => {
      const here = left
      left += (wide.get(name) ?? 0) + GAP
      return here
    })
  }

  const lift = () => {
    start = mouse
    ghost = document.createElement('div')
    ghost.className = 'ghost'
    ghost.ariaHidden = 'true'
    ghost.textContent = o.name
    ghost.style.cssText = `left: ${box.left}px; top: ${box.top}px; width: ${box.width}px`
    ghost.dataset.kind = o.kind
    if (o.on) ghost.dataset.on = ''
    page().append(ghost)
    document.documentElement.dataset.dragging = 'free'
    if (line) line.dataset.held = ''
    void ghost.offsetWidth
    ghost.dataset.up = ''
    if (!menu) flushSync(() => o.show(held))
  }

  /** Brings it to the mouse and finds out where it would land. */
  const follow = () => {
    const row = nav.getBoundingClientRect()
    const level = row.top + row.height / 2 - TAB / 2
    const off = box.top + mouse.y - start.y - level
    // Out of the row it only moves along the row. Out of a menu it is free, and drawn to the row close to it.
    const pull = menu ? Math.max(0, 1 - Math.abs(off) / 44) ** 2 : 1
    const spots = places()
    const button = dots?.getBoundingClientRect()
    const middle = button ? button.left + button.width / 2 : -Infinity
    const last = Math.max(spots.at(-1)!, middle - box.width / 2)
    const x = box.left + mouse.x - start.x
    // It moves in whole pixels from where the word stood, so the letters stay exactly as sharp.
    const right = Math.round(x + (between(x, spots[o.fixed]!, last) - x) * pull - box.left)
    const down = Math.round(level + off * (1 - pull) - box.top)
    spot = { left: box.left + right, top: box.top + down }
    ghost!.style.translate = `${right}px ${down}px`

    if (inside && !menu!.contains(document.elementFromPoint(mouse.x, mouse.y))) {
      inside = false
      o.leave()
    }
    const over = !inside && Math.abs(off) * (menu ? 1 : 0) < 40
    const into =
      over &&
      (Math.abs(spot.left + box.width / 2 - middle) < 20 ||
        (!menu && Math.abs(mouse.x - middle) < 20))
    counts = over
    let at = home.at
    if (into) at = held.at
    else if (over) {
      const away = spots.map((left) => Math.abs(left - spot.left))
      at = away.indexOf(Math.min(...away.slice(o.fixed)), o.fixed)
    }
    if (at === held.at && into === !!held.into) return
    held = { ...home, ...(at !== undefined && { at }), into }
    ghost!.toggleAttribute('data-into', into)
    document.documentElement.dataset.dragging = into ? 'into' : 'free'
    flushSync(() => o.show(held))
  }

  /** In a small window the row moves on by itself when something is held at its edge. */
  const scroll = (now: number) => {
    frame = 0
    const row = nav.getBoundingClientRect()
    const side = mouse.x < row.left + 32 ? -1 : mouse.x > row.right - 32 ? 1 : 0
    if (!ghost || !counts || held.into || !side) return void (time = 0)
    const was = nav.scrollLeft
    nav.scrollLeft += side * Math.max(1, Math.min(now - (time || now - 8), 32) * 0.4)
    time = now
    if (nav.scrollLeft === was) return void (time = 0)
    follow()
    frame = requestAnimationFrame(scroll)
  }

  const move = (e: PointerEvent) => {
    if (!(e.buttons & 1)) return cancel()
    mouse = { x: e.clientX, y: e.clientY }
    if (!ghost) {
      if (Math.hypot(mouse.x - start.x, mouse.y - start.y) < 5) return
      lift()
    }
    follow()
    frame ||= requestAnimationFrame(scroll)
  }

  const end = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', cancel)
    removeEventListener('keydown', key, true)
    cancelAnimationFrame(frame)
    const settled = () => delete nav.parentElement!.dataset.ready
    if (!ghost) return settled()
    // Putting it down is not a click.
    const hush = (click: Event) => click.stopPropagation()
    addEventListener('click', hush, { capture: true, once: true })
    setTimeout(() => removeEventListener('click', hush, true), 50)

    if (counts) flushSync(() => o.drop(held))
    delete document.documentElement.dataset.dragging
    const last = ghost
    const place = nav.querySelector<HTMLElement>('[data-held]')
    const goal = inside
      ? { x: box.left + box.width / 2, y: box.top + TAB / 2 }
      : rest(place ?? dots ?? nav)
    const lands = { left: goal.x - box.width / 2, top: goal.y - TAB / 2 }
    // The mouse may still be on it, then it stays as dark as it is.
    if (Math.abs(mouse.x - goal.x) < box.width / 2 && Math.abs(mouse.y - goal.y) < TAB / 2)
      last.dataset.under = ''
    delete last.dataset.up
    const finish = () => {
      if (line) delete line.dataset.held
      flushSync(o.done)
      last.remove()
      settled()
    }
    if (still()) return finish()
    last.style.left = `${lands.left}px`
    last.style.top = `${lands.top}px`
    last.style.translate = 'none'
    last.animate(
      [
        { translate: `${spot.left - lands.left}px ${spot.top - lands.top}px` },
        { translate: '0 0', ...(!inside && !place && { scale: 0.4, opacity: 0 }) },
      ],
      { ...FOLLOW, fill: 'forwards' },
    ).onfinish = finish
  }

  const cancel = () => {
    counts = false
    if (ghost && !inside) flushSync(() => o.show(home))
    end()
  }
  const key = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !ghost) return
    e.stopPropagation()
    cancel()
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
  addEventListener('pointercancel', cancel)
  addEventListener('keydown', key, true)
}

/** A tab that is put away flies into the three dots. */
export function putAway(tab: HTMLElement, dots: HTMLElement, change: () => void) {
  const from = tab.getBoundingClientRect()
  const copy = tab.cloneNode(true) as HTMLElement
  flushSync(change)
  if (still()) return
  copy.inert = true
  copy.style.cssText = `position: fixed; left: ${from.left}px; top: ${from.top}px; z-index: 30; pointer-events: none`
  page().append(copy)
  const x = rest(dots).x - from.left - from.width / 2
  copy.animate(
    { translate: ['0 0', `${x}px 0`], scale: [1, 0.4], opacity: [1, 0] },
    { ...FOLLOW, fill: 'forwards' },
  ).onfinish = () => copy.remove()
}

/** While tabs glide in a row they may reach over its end, as long as there is nothing to scroll. */
const loose = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>()
export function loosen(nav: HTMLElement) {
  if (nav.scrollWidth > nav.clientWidth + 1) return
  nav.dataset.moving = ''
  clearTimeout(loose.get(nav))
  loose.set(
    nav,
    setTimeout(() => delete nav.dataset.moving, 400),
  )
}

/** A tab or a place that is new in the row. */
export function arrive(tab: HTMLElement) {
  if (still()) return
  tab.animate({ opacity: [0, 1], scale: [0.9, 1] }, FOLLOW)
}
