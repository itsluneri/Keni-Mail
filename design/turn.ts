import { calm } from './cascade.ts'
import { still } from './motion.ts'

/** Everything in here runs on this one clock: the card, the edge of its white paper, and both pages. */
const TURN = { duration: 270, easing: 'cubic-bezier(0.306, 0.168, 0.1, 1)' }
/** How far the pages move to the side. */
const FAR = 14
const BLUR = 'blur(2px)'
/** The old page is gone before one could read the new one through it. */
const GOES = 80
const COMES = { duration: 170, delay: 40, fill: 'backwards' } as const
/** Without a gray base the edge of the paper lies outside of the card, with its round corners. */
const OUTSIDE = 18

/** Where the last menu stood, a copy of what was in it, and how far down its white paper went. */
type Last = { card: DOMRect; copy: HTMLElement; edge: number; spot: string; inner: boolean }
let last: Last | undefined

const baseOf = (page: Element) => page.querySelector<HTMLElement>(':scope > .menu-base')
const paperOf = (page: Element) => page.querySelector<HTMLElement>(':scope > .menu-sheet')!
/** Where the paper of a page ends when nothing moves. */
const endOf = (page: Element) =>
  paperOf(page).offsetHeight + (baseOf(page)?.offsetHeight ? 0 : OUTSIDE)

/** Called by a menu right before it goes. If another one comes in the same moment, that one starts as this one.
    `spot` is the place it was opened at, and an `inner` one is a step further in. */
export function handOver(card: Element, page: HTMLElement, spot: string, inner: boolean) {
  if (still()) return
  const at = card.getBoundingClientRect()
  const sheet = page.parentElement!.querySelector(':scope > .morph-sheet')
  const copy = page.cloneNode(true) as HTMLElement
  // It may be on its way itself, and then it goes on from there.
  const { opacity, filter, translate } = getComputedStyle(page)
  Object.assign(copy.style, { width: `${page.offsetWidth}px`, opacity, filter, translate })
  const typed = page.querySelectorAll('input')
  copy.querySelectorAll('input').forEach((one, nth) => (one.value = typed[nth]!.value))
  const edge = sheet ? sheet.getBoundingClientRect().bottom - at.top : endOf(page)
  last = { card: at, copy, edge, spot, inner }
  setTimeout(() => (last = undefined))
}

export function takeOver() {
  const it = last
  last = undefined
  return it
}

/**
 * One menu turns into the next. A step further in, the pages move to the left, and back they move to the right.
 * A menu somewhere else has no side it comes from, so there they only change. What stands on the gray base keeps to
 * the edge of the paper, so that one never runs over a word.
 */
export function turn(
  from: Last,
  o: { box: HTMLElement; page: HTMLElement; card: Element; face: HTMLElement },
  spot: string,
  inner: boolean,
) {
  const { box, page, face } = o
  const { copy } = from
  const now = o.card.getBoundingClientRect()
  const way = from.spot === spot ? Number(inner) - Number(from.inner) : 0
  const edge = endOf(page)
  // What is cut off already belongs to the lists that are closed.
  const hidden = box.offsetHeight - now.height
  const wide = Math.max(from.card.width, now.width)
  const tall = Math.max(from.card.height, now.height)
  const { width, height } = box.style
  page.style.width = `${page.offsetWidth}px`
  box.dataset.morphs = ''
  copy.dataset.leaves = ''
  copy.inert = true
  page.after(copy)
  const sheet = document.createElement('div')
  sheet.className = 'morph-sheet'
  const reach = Math.max(from.edge, edge)
  sheet.style.height = `${reach}px`
  face.prepend(sheet)

  // It is as big as the bigger one all the time and cut out, so its edges move in fractions of a pixel.
  box.style.width = `${wide}px`
  box.style.height = `${tall + hidden}px`
  const how = { ...TURN, fill: 'both' } as const
  const run = box.animate(
    {
      transform: [
        `translate(${from.card.left - now.left}px, ${from.card.top - now.top}px)`,
        'translate(0, 0)',
      ],
      '--less-wide': [`${wide - from.card.width}px`, `${wide - now.width}px`],
      '--less-tall': [`${tall - from.card.height}px`, `${tall - now.height}px`],
    },
    how,
  )
  const down = (y: number) => `translateY(${y}px)`
  sheet.animate({ transform: [down(from.edge - reach), down(edge - reach)] }, how)
  const bases = [page, copy].map((one) => {
    const end = endOf(one)
    return baseOf(one)?.animate({ transform: [down(from.edge - end), down(edge - end)] }, how)
  })

  // What stands further down than the edge of the paper isn't seen yet, or it would lie on the words of the base.
  const papers = [page, copy].map((one) => {
    const paper = paperOf(one)
    const cut = (edge: number) => `inset(0 0 ${Math.max(0, paper.offsetHeight - edge)}px)`
    return paper.animate({ clipPath: [cut(from.edge), cut(edge)] }, how)
  })

  calm(page)
  const { translate, opacity, filter } = copy.style
  copy.animate({ translate: [translate, `${-way * FAR}px 0`] }, how)
  const goes = { duration: GOES, easing: 'linear', fill: 'both' } as const
  copy.animate({ opacity: [opacity, '0'] }, goes)
  copy.animate({ filter: [filter === 'none' ? 'blur(0)' : filter, BLUR] }, goes)
  page.animate({ translate: [`${way * FAR}px 0`, '0 0'] }, TURN)
  // Solid while it is still out of focus, so one never sees a sharp ghost of it.
  page.animate({ opacity: [0, 1] }, { ...COMES, duration: 60 })
  page.animate(
    { filter: [BLUR, 'blur(0)'] },
    { ...COMES, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
  )

  const over = () => {
    run.oncancel = null
    run.cancel()
    bases.forEach((one) => one?.cancel())
    papers.forEach((one) => one.cancel())
    copy.remove()
    sheet.remove()
    delete box.dataset.morphs
    Object.assign(box.style, { width, height })
    page.style.width = ''
  }
  run.onfinish = over
  run.oncancel = over
}
