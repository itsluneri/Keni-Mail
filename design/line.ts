import { MOVE, still } from './motion.ts'

/** How far the line below an account starts and ends inside it, as in new.css. */
const INSET = 12

let running: Animation | undefined

/** Where the line of an account is right now, also while it still moves. */
function place(account: HTMLElement) {
  const { e: moved, a: wide } = new DOMMatrixReadOnly(
    getComputedStyle(account, '::after').transform,
  )
  return {
    left: account.offsetLeft + INSET + moved,
    width: (account.offsetWidth - 2 * INSET) * wide,
  }
}

/** The line slides over from the last account in one piece, with a soft start and a soft stop. */
export function slide(last: HTMLElement | null, account: HTMLElement) {
  if (!last || last === account || still()) return
  const from = place(last)
  running?.cancel()
  const to = place(account)
  const start = `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})`
  running = account.animate(
    { transform: [start, 'translateX(0px) scaleX(1)'] },
    { ...MOVE, pseudoElement: '::after' },
  )
}

/** The left and the right edge of the card behind the open mailbox, counted from the start of the row. */
export type Edges = { left: number; right: number }

const edges = (tab: HTMLElement): Edges => ({
  left: tab.offsetLeft,
  right: tab.offsetLeft + tab.offsetWidth,
})

let card: { run: Animation; from: Edges; to: Edges } | undefined

/** Where that card is right now, also while it still moves. */
export function cardAt(tab: HTMLElement): Edges {
  const { left, right } = edges(tab)
  if (!card) return { left, right }
  const rest = 1 - (card.run.effect!.getComputedTiming().progress ?? 1)
  return {
    left: left + (card.from.left - card.to.left) * rest,
    right: right + (card.from.right - card.to.right) * rest,
  }
}

const TALL = 30
const CORNER = 15

/** The shape from shape.css in numbers. */
const cut = (left: number, right: number) => {
  const near = CORNER * 0.255
  const to = (x: number, y: number) => `${x}px ${y}px`
  return `shape(from ${to(left + CORNER, 0)}, line to ${to(right - CORNER, 0)}, curve to ${to(right, CORNER)} with ${to(right - near, 0)} / ${to(right, near)}, line to ${to(right, TALL - CORNER)}, curve to ${to(right - CORNER, TALL)} with ${to(right, TALL - near)} / ${to(right - near, TALL)}, line to ${to(left + CORNER, TALL)}, curve to ${to(left, TALL - CORNER)} with ${to(left + near, TALL)} / ${to(left, TALL - near)}, line to ${to(left, CORNER)}, curve to ${to(left + CORNER, 0)} with ${to(left, near)} / ${to(left + near, 0)}, close)`
}

/** The card glides over from the last mailbox and takes the width of the new one on the way. */
export function slideCard(row: HTMLElement, tab: HTMLElement, from: Edges) {
  const interrupted = card?.run.playState === 'running'
  card?.run.cancel()
  if (still()) return
  const to = edges(tab)
  const left = from.left - to.left
  const right = from.right - to.left
  const wide = tab.offsetWidth
  // It has room for both places and is cut out of that, so its corners never get squeezed.
  const start = Math.min(0, left)
  const end = Math.max(wide, right)
  const room = { left: `${start}px`, right: `${wide - end}px` }
  row.dataset.slides = ''
  const run = tab.animate(
    [
      { ...room, clipPath: cut(left - start, right - start) },
      { ...room, clipPath: cut(-start, wide - start) },
    ],
    { duration: interrupted ? 140 : 190, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', pseudoElement: '::before' },
  )
  const mine = { run, from, to }
  card = mine
  run.onfinish = run.oncancel = () => {
    if (card !== mine) return
    card = undefined
    delete row.dataset.slides
  }
}
