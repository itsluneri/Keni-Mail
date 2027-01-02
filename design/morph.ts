import { BACK, calm, come, freeze, GROW, leave, PAGE, SMALL } from './cascade.ts'
import { MOVE, still } from './motion.ts'

/** A card that has just made room for another one: where it was, and a copy of what stood on it. `foot` is how much
    of the gray base one saw below its white paper, and `color` is what that base looked like. */
type Last = {
  card: DOMRect
  copy: HTMLElement
  tops: [what: Element, top: number][]
  foot: number
  color: string
}
let last: Last | undefined

/** What scrolls in a box goes on below the edge one sees, so there the box says where that is. */
const PAPER = '.paper-box, .paper, .menu-sheet'

/** While it still turns, its paper has the color of nothing and lies on one that all of them share. */
const footOf = (card: DOMRect, inside: HTMLElement) => {
  const sheet = inside.parentElement!.querySelector(':scope > .morph-sheet')
  const paper = sheet ?? inside.querySelector(PAPER)
  return paper ? Math.max(0, card.bottom - paper.getBoundingClientRect().bottom) : 0
}

/** Called by a card right before it goes. If another one comes in the same moment, that one starts as this one. */
export function handOver(card: Element, inside: HTMLElement) {
  if (still()) return
  const copy = inside.cloneNode(true) as HTMLElement
  copy.style.width = `${inside.offsetWidth}px`
  copy.style.height = `${inside.offsetHeight}px`
  freeze(inside, copy)
  // How far something was scrolled isn't copied along.
  const tops: Last['tops'] = []
  const copies = copy.querySelectorAll('*')
  inside.querySelectorAll('*').forEach(({ scrollTop }, nth) => {
    if (scrollTop) tops.push([copies[nth]!, scrollTop])
  })
  const at = card.getBoundingClientRect()
  const color = getComputedStyle(card).backgroundColor
  last = { card: at, copy, tops, foot: footOf(at, inside), color }
  setTimeout(() => (last = undefined))
}

export function takeOver() {
  const it = last
  last = undefined
  return it
}

/**
 * One card turns into the next. It takes its new size in one movement, and what stands on it changes piece by piece
 * (cascade.ts). The white paper and the gray base below it are there all the time, they only change their size.
 */
export function morph(
  from: Last,
  o: {
    /** What has the size, and what stands on it. */
    box: HTMLElement
    inside: HTMLElement
    /** The card as one sees it. The lower part of a menu can be hidden. */
    card: Element
    /** What carries the color of the card. The paper lies on it. */
    ground: HTMLElement
    /** It stays in the middle of the window by itself. */
    middle?: boolean
  },
) {
  const { box, inside, ground } = o
  const { copy } = from
  const now = o.card.getBoundingClientRect()
  const hidden = box.offsetHeight - now.height
  const x = from.card.left - now.left
  const y = from.card.top - now.top
  const foot = footOf(now, inside)
  const place = getComputedStyle(box)
  const to = (value: string, by: number) => [`${Number.parseFloat(value) + by}px`, value]
  const move = o.middle ? GROW : MOVE
  // From a big window into a small one is the way in, and the other way round one goes back.
  const way = o.middle && now.width > from.card.width ? -1 : 1
  const pace = !o.middle ? SMALL : way > 0 ? PAGE : BACK
  inside.style.width = `${inside.offsetWidth}px`
  inside.style.height = `${inside.offsetHeight}px`
  box.dataset.morphs = ''
  copy.dataset.leaves = ''
  copy.inert = true
  inside.after(copy)
  for (const [what, top] of from.tops) what.scrollTop = top
  const sheet = document.createElement('div')
  sheet.className = 'morph-sheet'
  ground.prepend(sheet)

  const run = box.animate(
    {
      width: [`${from.card.width}px`, `${now.width}px`],
      height: [`${from.card.height + hidden}px`, `${now.height + hidden}px`],
      ...(!o.middle && { left: to(place.left, x), top: to(place.top, y) }),
    },
    // Until everything is put back it must not lose its size, not even for one frame.
    { ...move, fill: 'forwards' },
  )
  sheet.animate(
    { bottom: [`${from.foot + hidden}px`, `${foot + hidden}px`] },
    { ...move, fill: 'forwards' },
  )
  if (!o.middle) {
    inside.animate({ translate: [`${-x}px ${-y}px`, '0 0'] }, move)
    copy.animate({ translate: ['0 0', `${x}px ${y}px`] }, move)
  }
  // What stands on the gray base keeps to it while the edge of the paper moves, so it never lies on the white.
  const keep = (page: HTMLElement) => {
    const base = page.querySelector<HTMLElement>(':scope > .dialog-base')
    if (!base) return
    const off = (tall: number, foot: number) =>
      `translateY(${(tall - page.offsetHeight) / 2 + base.offsetHeight - foot}px)`
    base.animate(
      { transform: [off(from.card.height, from.foot), off(now.height, foot)] },
      { ...move, fill: 'forwards' },
    )
  }
  if (o.middle) {
    // Not every window has the same base, so that turns from one into the other as well.
    const { backgroundColor } = getComputedStyle(ground)
    if (backgroundColor !== from.color)
      ground.animate({ backgroundColor: [from.color, backgroundColor] }, move)
    keep(inside)
    keep(copy)
  }
  calm(inside)
  calm(copy)
  leave(copy, way, pace)
  come(inside, way, pace)
  const over = () => {
    run.oncancel = null
    run.cancel()
    copy.remove()
    sheet.remove()
    delete box.dataset.morphs
    inside.style.width = ''
    inside.style.height = ''
  }
  run.onfinish = over
  run.oncancel = over
}
