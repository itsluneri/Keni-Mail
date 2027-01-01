import { FADE, LATE, MOVE, still } from './motion.ts'

/** A card that has just made room for another one: where it was, and a copy of what stood on it. */
/** `seen` is less than 1 when it was still coming itself. */
type Last = { card: DOMRect; copy: HTMLElement; tops: [nth: number, top: number][]; seen: number }
let last: Last | undefined

/** Called by a card right before it goes. If another one comes in the same moment, that one starts as this one. */
export function handOver(card: Element, inside: HTMLElement) {
  if (still()) return
  const copy = inside.cloneNode(true) as HTMLElement
  copy.style.width = `${inside.offsetWidth}px`
  copy.style.height = `${inside.offsetHeight}px`
  // How far something was scrolled isn't copied along.
  const tops: Last['tops'] = []
  inside.querySelectorAll('*').forEach(({ scrollTop }, nth) => {
    if (scrollTop) tops.push([nth, scrollTop])
  })
  const seen = Number(getComputedStyle(inside).opacity)
  last = { card: card.getBoundingClientRect(), copy, tops, seen }
  setTimeout(() => (last = undefined))
}

export function takeOver() {
  const it = last
  last = undefined
  return it
}

/**
 * One card turns into the next. It takes its new size in one movement, what stood on it fades in the first half,
 * and what comes is seen in the second. Neither of the two moves on the way, only the edge around them does.
 */
export function morph(
  from: Last,
  o: {
    /** What has the size, and what stands on it. */
    box: HTMLElement
    inside: HTMLElement
    /** The card as one sees it. The lower part of a menu can be hidden. */
    card: Element
    /** What carries the color of the card. In between it is white, like the paper on it. */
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
  const place = getComputedStyle(box)
  const to = (value: string, by: number) => [`${Number.parseFloat(value) + by}px`, value]
  inside.style.width = `${inside.offsetWidth}px`
  inside.style.height = `${inside.offsetHeight}px`
  box.dataset.morphs = ''
  copy.dataset.leaves = ''
  copy.inert = true
  inside.after(copy)
  const all = copy.querySelectorAll('*')
  for (const [nth, top] of from.tops) if (all[nth]) all[nth].scrollTop = top

  const run = box.animate(
    {
      width: [`${from.card.width}px`, `${now.width}px`],
      height: [`${from.card.height + hidden}px`, `${now.height + hidden}px`],
      ...(!o.middle && { left: to(place.left, x), top: to(place.top, y) }),
    },
    MOVE,
  )
  if (!o.middle) {
    inside.animate({ translate: [`${-x}px ${-y}px`, '0 0'] }, MOVE)
    copy.animate({ translate: ['0 0', `${x}px ${y}px`] }, MOVE)
  }
  inside.animate({ opacity: [0, 1] }, LATE)
  copy.animate({ opacity: [from.seen, 0] }, { ...FADE, fill: 'forwards' })
  const color = getComputedStyle(ground).backgroundColor
  ground.animate({ backgroundColor: ['#ffffff', color] }, LATE)
  const over = () => {
    copy.remove()
    delete box.dataset.morphs
    inside.style.width = ''
    inside.style.height = ''
  }
  run.onfinish = over
  run.oncancel = over
}
