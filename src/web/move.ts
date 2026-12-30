import { flushSync } from 'react-dom'

/** What happens on the way from one page to the next. */
export type Way = 'open' | 'close' | 'next' | 'before' | 'write' | 'box' | ''

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const EASE = 'cubic-bezier(0.2, 0.85, 0.25, 1)'
/** Two steps closer together than this are only drawn, so holding a key down stays quick. */
const RUSH = 200

let inside = false
let last = 0

/** True while the next page is put together. Nothing in it starts a movement of its own then. */
export const isMoving = () => inside

const find = (selector: string) => document.querySelector<HTMLElement>(selector)

/** What of the list can be seen, from top to bottom. */
function seen() {
  const list = find('.list:not(.ghost)')
  if (!list) return []
  const { top, bottom } = list.getBoundingClientRect()
  const parts = [...list.querySelectorAll<HTMLElement>('.row, .era')]
    .map((part) => ({ part, at: part.getBoundingClientRect() }))
    .filter(({ at }) => at.bottom > top && at.top < bottom)
    .sort((a, b) => a.at.top - b.at.top)
    .map(({ part }) => part)
  return parts.length
    ? parts
    : [...list.querySelectorAll('.subs > h2, .sub, .empty > :not(canvas)')]
}

/** The mailbox and the account that are open, to know on which side the next one is. */
const tabs = () =>
  ['.account[aria-current]', '.tab[aria-current]', '.side-row[aria-current]'].map((one) =>
    find(one)?.getBoundingClientRect(),
  )

/** Parts come in one after the other. Only moves and fades, which the graphics card does alone. */
function come(parts: Iterable<Element>, x: number, y: number, gap = 0, wait = 0) {
  let n = 0
  for (const part of parts)
    part.animate(
      [
        { opacity: 0, translate: `${x}px ${y}px`, easing: EASE },
        { opacity: 1, offset: 0.45 },
        { translate: '0 0' },
      ],
      { duration: 420, delay: wait + Math.min(n++, 18) * gap, fill: 'backwards' },
    )
}

type Held = { copy: HTMLElement; holder: Element; parts: Element[]; unseen: Element[]; top: number }

/** Remembers a part of the page and where it stands, to let it leave once the next one is there. */
function hold(it: HTMLElement | null): Held | null {
  const holder = it?.closest('main')
  if (!it || !holder) return null
  const at = it.getBoundingClientRect()
  const from = holder.getBoundingClientRect()
  const copy = it.cloneNode(false) as HTMLElement
  copy.classList.add('ghost')
  copy.inert = true
  Object.assign(copy.style, {
    left: `${at.left - from.left}px`,
    top: `${at.top - from.top}px`,
    width: `${at.width}px`,
    height: `${at.height}px`,
  })
  const unseen = [...it.querySelectorAll('.row')].filter((row) => {
    const { top, bottom } = row.getBoundingClientRect()
    return bottom < at.top || top > at.bottom
  })
  return { copy, holder, parts: [...it.children], unseen, top: it.scrollTop }
}

/** Moves out of sight and is gone. */
function away(it: HTMLElement, x: number, y: number) {
  const run = it.animate([{ opacity: 1 }, { opacity: 0, translate: `${x}px ${y}px` }], {
    duration: 130,
    easing: 'ease-out',
    fill: 'forwards',
  })
  run.onfinish = run.oncancel = () => it.remove()
}

/** The list React took off the page stands there again for a moment and leaves. */
function leave(held: Held | null, x: number, y: number) {
  const gone = held?.parts.filter((one) => !one.isConnected) ?? []
  const [first] = gone
  if (!held || !(first instanceof HTMLElement)) return false
  for (const row of held.unseen) if (!row.isConnected) row.remove()
  if (held.top) first.style.marginTop = `${-held.top}px`
  held.copy.append(...gone)
  held.holder.append(held.copy)
  away(held.copy, x, y)
  return true
}

type Mover = Element & { moveBefore?(node: Node, before: Node | null): void }

/**
 * Takes the open mail off its page before that changes. It moves as it is, so a newsletter in it
 * doesn't load again.
 */
function takePage(bar: boolean) {
  const page = find('main .reading:not(.ghost) > .page')
  const column = page?.querySelector<HTMLElement>('.column')
  const held = hold(page?.parentElement ?? null)
  if (!page || !column || !held) return null
  const inner = page.cloneNode(false) as Mover & HTMLElement
  const [at, from] = [page.getBoundingClientRect(), page.parentElement!.getBoundingClientRect()]
  inner.style.cssText = `position:absolute;left:0;right:0;top:${at.top - from.top}px;bottom:0`
  const top = page.scrollTop
  // Its buttons only leave when the next page has none.
  const buttons = bar && page.parentElement?.querySelector('.mail-bar')
  if (buttons) held.copy.append(buttons.cloneNode(true))
  held.copy.append(inner)
  held.holder.append(held.copy)
  if (inner.moveBefore) inner.moveBefore(column, null)
  else inner.append(column)
  if (top) column.style.marginTop = `${-top}px`
  return held.copy
}

/** Another mailbox comes in from the side its tab is on, and the last one leaves to the other. */
function turn(from: (DOMRect | undefined)[], old: Held | null) {
  let [x, y] = [0, 0]
  for (const [n, now] of tabs().entries()) {
    const was = from[n]
    if (!now || !was || x || y) continue
    x = Math.sign(Math.round(now.left - was.left))
    y = Math.sign(Math.round(now.top - was.top))
  }
  const swapped = leave(old, x * -24, y * -14)
  come(seen(), x * 40, x ? 0 : y * 22 || 10, 9, swapped ? 30 : 0)
}

const pageParts = () => document.querySelectorAll('main .reading:not(.ghost) .column > *')
const bars = () => document.querySelectorAll('main .reading:not(.ghost) > .mail-bar > div > *')

/** Changes the page, and lets the old one leave while the next one comes in. */
export function move(way: Way, change: () => void) {
  const now = performance.now()
  const rush = way !== 'open' && way !== 'close' && now - last < RUSH
  last = now
  for (const old of document.querySelectorAll('.ghost')) old.remove()
  if (rush || reduced.matches || document.hidden) return change()
  const from = way === 'box' ? tabs() : []
  const list = way === 'box' || way === 'write' || way === 'open' ? hold(find('.list')) : null
  const page = way === 'box' || way === 'open' ? null : takePage(way === 'close')
  inside = true
  try {
    flushSync(change)
  } finally {
    inside = false
  }
  // A mail that was sent flies off by itself.
  if (page && document.querySelector('.writer[data-leaving]')) page.remove()
  else if (page)
    away(page, way === 'close' ? 28 : 0, { next: -18, before: 18, write: -12 }[way as 'next'] ?? 0)

  if (way === 'box') turn(from, list)
  if (way === 'open') {
    leave(list, -28, 0)
    come(bars(), 36, 0, 0, 20)
    come(pageParts(), 36, 0, 32, 30)
  }
  if (way === 'close') come(seen(), -36, 0, 8, 30)
  if (way === 'next') come(pageParts(), 0, 26, 28, 20)
  if (way === 'before') come(pageParts(), 0, -26, 28, 20)
  if (way === 'write') {
    leave(list, 0, -12)
    come(bars(), 0, 16)
    come(pageParts(), 0, 30, 36, 30)
  }
}
