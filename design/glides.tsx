import { Component, createElement, createRef, type HTMLAttributes, type RefObject } from 'react'
import { FADE, LATE, MOVE, still } from './motion.ts'

/** Where something stands, counted from the corner of its box. */
type Part = {
  left: number
  top: number
  bottom: number
  width: number
  height: number
  /** Its line in the layout, whatever it does on the way there. */
  line: [top: number, bottom: number]
  /** How much of it is open, and how well one can see it, from 0 to 1. Less than 1 only while it moves. */
  open: number
  seen: number
}
type Stood = {
  tall: number
  parts: Map<HTMLElement, Part>
  room?: Element | undefined
  top?: number
}

const MINE = 'glides'
const move = { ...MOVE, id: MINE }
/** What is in a row with `data-cascades` rises one after the other, from left to right. */
const RISE = { duration: 460, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'backwards' } as const
const cascade = (row: HTMLElement) =>
  Array.from(row.children).forEach((one, n) =>
    one.animate({ opacity: [0, 1], translate: ['0 9px', '0 0'] }, { ...RISE, delay: 80 + n * 30 }),
  )

/** Cut off from below. All of it open, one also sees its fine edge and a small shadow. */
const cut = (open: number) => `inset(-8px -8px calc(${100 * (1 - open)}% - ${8 * open}px) -8px)`

/** What opens or folds right now, and between which two states. */
const folding = new WeakMap<Element, { run: Animation; from: number; to: number }>()
/** Below what a part stood that is on its way out. */
const spots = new WeakMap<Element, HTMLElement | null>()

const stop = (what: Element) => {
  for (const run of what.getAnimations()) if (run.id === MINE) run.cancel()
  folding.delete(what)
}
/** How far it is right now. Whatever comes next goes on from there, so nothing ever jumps. */
function state(what: Element) {
  const fold = folding.get(what)
  const progress = fold?.run.effect?.getComputedTiming().progress
  return {
    open: fold && typeof progress === 'number' ? fold.from + (fold.to - fold.from) * progress : 1,
    seen: what.getAnimations().some((run) => run.id === MINE)
      ? Number(getComputedStyle(what).opacity)
      : 1,
  }
}

function look(box: HTMLElement): Stood {
  const { left, top, height } = box.getBoundingClientRect()
  const parts = new Map<HTMLElement, Part>()
  for (const part of box.children as HTMLCollectionOf<HTMLElement>) {
    // One that is on its way out, or in somebody's hand, moves on its own.
    if (part.dataset.goes !== undefined || part.dataset.held !== undefined) continue
    const at = part.getBoundingClientRect()
    const own = part instanceof HTMLElement
    const start = own ? part.offsetTop : at.top
    parts.set(part, {
      left: at.left - left,
      top: at.top - top,
      bottom: at.bottom - top,
      width: at.width,
      height: at.height,
      line: [start, start + (own ? part.offsetHeight : at.height)],
      ...state(part),
    })
  }
  return { tall: height, parts }
}

/** How far the one at the foot of a box is from what stands above it. */
const gaps = (box: HTMLElement) =>
  (Array.from(box.children) as HTMLElement[])
    .filter((one) => one.dataset.foot !== undefined)
    .map((one) => [one, getComputedStyle(one).marginTop] as const)

/** How high it is in the end. Something in it may be on its way to another height itself, and isn't there yet. */
function tallIn(box: HTMLElement) {
  const runs = box
    .getAnimations({ subtree: true })
    .filter((run) => run.id === MINE && (run.effect as KeyframeEffect).target !== box)
  const were = runs.map((run) => run.currentTime)
  for (const run of runs) run.currentTime = Number(run.effect!.getComputedTiming().endTime)
  const { height } = box.getBoundingClientRect()
  const feet = new Map(gaps(box))
  runs.forEach((run, nth) => (run.currentTime = were[nth]!))
  return { tall: height, feet }
}

/** What it lies in and is scrolled right now. */
function scrolled(box: HTMLElement) {
  for (let one = box.parentElement; one; one = one.parentElement) if (one.scrollTop > 0) return one
  return undefined
}

/** Whether something has its line for itself. */
function alone(part: HTMLElement, { parts }: Stood) {
  const [top, bottom] = parts.get(part)!.line
  for (const [other, { line }] of parts)
    if (other !== part && Math.min(line[1], bottom) - Math.max(line[0], top) > 1) return false
  return bottom > top
}

function stretch(box: HTMLElement, from: number, to: number, how = MOVE) {
  if (Math.abs(to - from) < 0.5) return
  // One that has to scroll keeps its scrollbar on the way. No other one may show any for that moment.
  const scrolls =
    getComputedStyle(box).overflowY === 'auto' && box.scrollHeight > box.clientHeight + 1
  // Only above and below: cards have their fine edge outside, and at the sides it has to stay.
  const cuts = !scrolls && { overflowY: ['clip', 'clip'] }
  box.animate({ height: [`${from}px`, `${to}px`], ...cuts }, { ...how, id: MINE })
}

/** Opens or folds like a drawer: its lower edge moves along with everything below it, so there is never a gap. */
function fold(part: HTMLElement, from: number, to: number, way: [string, string]) {
  const run = part.animate(
    { translate: way, clipPath: [cut(from), cut(to)] },
    to ? move : { ...move, fill: 'forwards' },
  )
  folding.set(part, { run, from, to })
  return run
}

type Float = boolean | 'rise'

function play(
  box: HTMLElement,
  before: Stood,
  how: { swaps: boolean; floats: Float; pace?: typeof MOVE | undefined },
) {
  for (const one of [box, ...box.children] as HTMLElement[])
    if (one.dataset.goes === undefined) stop(one)
  // First look at everything, then move it. The other way round, every look would cost a layout.
  const now = { ...look(box), ...tallIn(box) }
  const grows = now.tall > before.tall + 0.5
  // What stands at the foot of a box would go along with its edge, and glide on top of that. So its distance to what
  // is above it only changes by as much as that one grows or shrinks.
  for (const [foot, gap] of gaps(box))
    foot.animate({ marginTop: [gap, now.feet.get(foot)!] }, { ...MOVE, ...how.pace, id: MINE })
  // Floating cards don't push the page around. Clipping their stack would cut off their shadows.
  if (!how.floats) stretch(box, before.tall, now.tall, how.pace)
  // Without all it had in it, the page couldn't stay scrolled that far for a moment. Now it is as high as before.
  if (before.room && before.room.scrollTop !== before.top) before.room.scrollTop = before.top!
  if (how.swaps) return
  // Where something goes and something else comes instead, right below the same thing. Of those two one is seen in
  // the first half and the other in the second, so their words never lie on each other.
  const between = (parts: Stood['parts'], other: Stood['parts']) => {
    const found = new Set<HTMLElement | null>()
    let above: HTMLElement | null = null
    for (const part of parts.keys()) {
      if (other.has(part)) above = part
      else found.add(above)
    }
    return found
  }
  const goes = between(before.parts, now.parts)
  const comes = between(now.parts, before.parts)
  const leaving = Array.from(box.children).filter(
    (one) => (one as HTMLElement).inert && spots.has(one),
  )
  let above: HTMLElement | null = null
  // `drift` is how far the one above it moves, and it goes along with that one.
  let drift = 0
  let first: number | undefined
  for (const [part, at] of now.parts) {
    const was = before.parts.get(part)
    if (was) {
      above = part
      drift = was.bottom - at.bottom
      first = undefined
      const [x, y] = [was.left - at.left, was.top - at.top]
      // It was still opening, so it goes on with that.
      if (was.open < 1) fold(part, was.open, 1, [`${x}px ${y}px`, '0 0'])
      else if (Math.abs(x) + Math.abs(y) > 0.5)
        part.animate({ translate: [`${x}px ${y}px`, '0 0'] }, move)
      if (was.seen < 1) part.animate({ opacity: [was.seen, 1] }, { ...FADE, id: MINE })
      continue
    }
    first ??= at.top
    if (how.floats === 'rise') {
      part.animate(
        { translate: ['0 80px', '0 0'] },
        { id: MINE, duration: 850, easing: 'cubic-bezier(0.077, 0.809, 0, 0.997)' },
      )
      part.animate(
        { opacity: [0, 1] },
        { id: MINE, duration: 460, easing: 'cubic-bezier(0.456, 0.221, 0.35, 1)' },
      )
      continue
    }
    if (how.floats || !alone(part, now)) {
      part.animate({ opacity: [0, 1] }, { ...(grows ? LATE : FADE), id: MINE })
      continue
    }
    if (part.dataset.cascades !== undefined) {
      cascade(part)
      continue
    }
    // The same thing is just folding here. Then this one opens again from where that one is.
    const same = leaving.find(
      (one) =>
        spots.get(one) === above &&
        one.tagName === part.tagName &&
        one.className === part.className,
    )
    const { open, seen } = same ? state(same) : { open: 0, seen: 0 }
    same?.remove()
    fold(part, open, 1, [`0 ${drift + first - at.top}px`, '0 0'])
    // Its lines fade in on their own.
    if (part.dataset.rises !== undefined && seen === 0) continue
    part.animate({ opacity: [seen, 1] }, goes.has(above) && !same ? { ...LATE, id: MINE } : move)
  }
  above = null
  drift = 0
  first = undefined
  for (const [part, was] of before.parts) {
    const at = now.parts.get(part)
    if (at) {
      above = part
      drift = at.bottom - was.bottom
      first = undefined
      continue
    }
    // One in somebody's hand isn't in the list right now, but it is still there.
    if (part.isConnected || !was.height) continue
    first ??= was.top
    const folds = !how.floats && alone(part, before)
    stop(part)
    spots.set(part, above)
    part.dataset.goes = ''
    part.inert = true
    Object.assign(part.style, {
      position: 'absolute',
      left: `${was.left - box.clientLeft + box.scrollLeft}px`,
      top: `${was.top - box.clientTop + box.scrollTop}px`,
      zIndex: '-1',
      width: `${was.width}px`,
      height: `${was.height}px`,
      margin: '0',
    })
    box.append(part)
    const fades = part.animate(
      { opacity: [was.seen, 0] },
      { ...(folds && !comes.has(above) ? MOVE : FADE), id: MINE, fill: 'forwards' },
    )
    const last = folds ? fold(part, was.open, 0, ['0 0', `0 ${drift + first - was.top}px`]) : fades
    last.onfinish = () => part.remove()
  }
}

/** Lets a box take its new height in one movement when something in it changes that React knows nothing about. */
export function grow(box: HTMLElement, change: () => void) {
  const { height } = box.getBoundingClientRect()
  change()
  stop(box)
  if (!still()) stretch(box, height, box.getBoundingClientRect().height)
}

/**
 * Things of which one can come or go. What has a line for itself opens and folds, what stands next to others
 * fades, everything else glides, and the box around them grows or shrinks along with that. It happens whenever
 * `of` changes.
 */
export class Glides extends Component<
  HTMLAttributes<HTMLElement> & {
    as?: 'div' | 'header' | 'label'
    of: unknown
    box?: RefObject<HTMLElement | null>
    /** One thing takes the place of another. Then only the box changes its height, the rest is up to them. */
    swaps?: boolean
    /** Floating cards fade in place or rise from below as they appear. */
    floats?: Float
    /** How its height changes, if not like everywhere else. */
    pace?: typeof MOVE
  }
> {
  own = this.props.box ?? createRef<HTMLElement>()
  override getSnapshotBeforeUpdate(was: { of: unknown }) {
    if (was.of === this.props.of || still()) return null
    const room = scrolled(this.own.current!)
    return { ...look(this.own.current!), room, top: room?.scrollTop ?? 0 }
  }
  override componentDidUpdate(_: unknown, __: unknown, before: Stood | null) {
    const { swaps = false, floats = false, pace } = this.props
    if (before) play(this.own.current!, before, { swaps, floats, pace })
  }
  override render() {
    const { as = 'div', className = '', ...rest } = this.props
    return createElement(as, {
      ...rest,
      of: undefined,
      box: undefined,
      swaps: undefined,
      floats: undefined,
      pace: undefined,
      className: `glides ${className}`,
      ref: this.own,
    })
  }
}
