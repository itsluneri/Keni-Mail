import { BACK, calm, come, freeze, GROW, leave, PAGE } from './cascade.ts'
import { still } from './motion.ts'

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
const PAPER = '.paper-box, .paper'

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

/** Meanwhile a title has no paper behind it. So what is scrolled below it is cut off there, or one would see it
    through the title. Gives back what takes that away again. */
function cutOff(page: HTMLElement) {
  const cuts: HTMLElement[] = []
  for (const head of page.querySelectorAll('.dialog-head')) {
    const { bottom } = head.getBoundingClientRect()
    for (const one of head.parentElement!.children) {
      const hidden = bottom - one.getBoundingClientRect().top
      if (one === head || !(one instanceof HTMLElement) || hidden < 1) continue
      one.style.clipPath = `inset(${hidden}px -40px -400px)`
      cuts.push(one)
    }
  }
  return () => cuts.forEach((one) => (one.style.clipPath = ''))
}

/**
 * One dialog turns into the next. It takes its new size in one movement, and what stands on it changes piece by piece
 * (cascade.ts). The white paper and the gray base below it are there all the time, they only change their size.
 */
export function morph(
  from: Last,
  o: {
    /** What has the size, and what stands on it. */
    box: HTMLElement
    inside: HTMLElement
  },
) {
  const { box, inside } = o
  const { copy } = from
  const now = box.getBoundingClientRect()
  const foot = footOf(now, inside)
  // From a big window into a small one is the way in, and the other way round one goes back.
  const way = now.width > from.card.width ? -1 : 1
  const pace = way > 0 ? PAGE : BACK
  inside.style.width = `${inside.offsetWidth}px`
  inside.style.height = `${inside.offsetHeight}px`
  // With another height, the soft edge of the next paper isn't where that one ends yet.
  box.dataset.morphs = Math.abs(from.card.height - now.height) > 1 ? 'tall' : ''
  copy.dataset.leaves = ''
  copy.inert = true
  inside.after(copy)
  for (const [what, top] of from.tops) what.scrollTop = top
  const sheet = document.createElement('div')
  sheet.className = 'morph-sheet'
  box.prepend(sheet)

  const run = box.animate(
    {
      width: [`${from.card.width}px`, `${now.width}px`],
      height: [`${from.card.height}px`, `${now.height}px`],
    },
    // Until everything is put back it must not lose its size, not even for one frame.
    { ...GROW, fill: 'forwards' },
  )
  sheet.animate({ bottom: [`${from.foot}px`, `${foot}px`] }, { ...GROW, fill: 'forwards' })
  // What stands on the gray base keeps to it while the edge of the paper moves, so it never lies on the white.
  const keep = (page: HTMLElement) => {
    const base = page.querySelector<HTMLElement>(':scope > .dialog-base')
    if (!base) return
    const off = (tall: number, foot: number) =>
      `translateY(${(tall - page.offsetHeight) / 2 + base.offsetHeight - foot}px)`
    base.animate(
      { transform: [off(from.card.height, from.foot), off(now.height, foot)] },
      { ...GROW, fill: 'forwards' },
    )
  }
  // Not every window has the same base, so that turns from one into the other as well.
  const { backgroundColor } = getComputedStyle(box)
  if (backgroundColor !== from.color)
    box.animate({ backgroundColor: [from.color, backgroundColor] }, GROW)
  keep(inside)
  keep(copy)
  const shows = [cutOff(inside), cutOff(copy)]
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
    for (const show of shows) show()
    inside.style.width = ''
    inside.style.height = ''
  }
  run.onfinish = over
  run.oncancel = over
}
