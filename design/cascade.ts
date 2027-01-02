import { still } from './motion.ts'

/** One page turns into the next piece by piece. What was there goes first and quickly, all nearly at once. Then what
    comes follows line by line, in the order in which one reads it. Both ways set off right away and land softly. */
const EASE = 'cubic-bezier(0.306, 0.168, 0.1, 1)'
/** The card, and whatever flies along with it. */
export const GROW = { duration: 500, easing: EASE }
/** In and out of focus. */
const FOCUS = 'cubic-bezier(0.45, 0, 0.55, 1)'
const BLUR = 3

type Pace = {
  comes: number
  goes: number
  /** When the first one comes, and how long after one line the next one does. */
  first: number
  step: number
  /** A long page doesn't take longer than this until its last line sets off. */
  most: number
  /** What stands on the gray base waits until that is where it belongs. */
  base: number
  rise: number
}
export const PAGE: Pace = {
  comes: 380,
  goes: 150,
  first: 130,
  step: 48,
  most: 340,
  base: 0,
  rise: 8,
}
/** The way back. One knows that page already, so it is there sooner. */
export const BACK: Pace = { ...PAGE, comes: 340, first: 90, step: 30, most: 240 }
/** Menus are small and one is in a hurry. */
export const SMALL: Pace = {
  comes: 210,
  goes: 90,
  first: 70,
  step: 14,
  most: 90,
  base: 160,
  rise: 4,
}

/** Only holds other things, so those come one by one. */
const HOLDS =
  '.glides, .add-form, .sync, .digits, .kinds, .phone-top > div, .menu-sheet, .menu-base'
/** Comes as a whole, and what stands on it comes a little later. */
const CARRIES = '.phone-top'
/** Small ones in a row follow each other twice as fast. */
const QUICK = '.digits > *, .kinds > *'

/** Doesn't move like words do. Thin lines only fade, or glide to their new place (add.tsx). */
const STAYS = '.foot-blur, .paper-blur, .add-line, [data-goes]'

/** The thin lines of a window come and go without moving and without a blur. They go from what one sees of them. */
function lines(root: HTMLElement, to: 0 | 1, time: KeyframeAnimationOptions) {
  const all = [
    ...Array.from(root.querySelectorAll('.add-line'), (one) => [one, undefined] as const),
    ...Array.from(root.querySelectorAll('.add-window'), (one) => [one, '::before'] as const),
  ]
  const from = all.map(([one, part]) => (to ? '0' : getComputedStyle(one, part).opacity))
  all.forEach(([one, pseudoElement], nth) =>
    one.animate({ opacity: [from[nth]!, `${to}`] }, { ...time, pseudoElement }),
  )
}

/** Everything that moves for itself, in the order in which one reads it. */
function pieces(root: HTMLElement) {
  const found: HTMLElement[] = []
  const look = (one: Element) => {
    if (!(one instanceof HTMLElement) || one.matches(STAYS)) return
    const holds = one.matches(HOLDS) || !!one.querySelector('.dialog-head')
    if (!holds) found.push(one)
    if (holds || one.matches(CARRIES)) for (const child of one.children) look(child)
  }
  for (const child of root.children) look(child)
  return found
}

const GONE = { opacity: '0', filter: `blur(${BLUR}px)` }
const seen = (one: HTMLElement) => {
  const { opacity, filter, translate } = getComputedStyle(one)
  return { opacity, filter, translate }
}

/** These come one by one, next to something that is there all the time (add.tsx). */
const ALONE = '.add-head > *, [data-kind] > *, .dialog-base > *, .add-line'

/** What was on its way out already, because somebody was quicker than that. */
const going = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-goes]'))

/** Gives a copy the look everything has right now, also halfway on its way. */
export function freeze(from: HTMLElement, copy: HTMLElement) {
  const all = (root: HTMLElement) => [
    ...pieces(root),
    ...going(root).flatMap((one) => [one, ...pieces(one)]),
    ...root.querySelectorAll<HTMLElement>(ALONE),
  ]
  const now = all(from).map(seen)
  all(copy).forEach((one, nth) => Object.assign(one.style, now[nth]))
  // The upright lines of a window only exist in the style (add.css).
  const windows = copy.querySelectorAll<HTMLElement>('.add-window')
  from
    .querySelectorAll('.add-window')
    .forEach((one, nth) =>
      windows[nth]!.style.setProperty('--seen', getComputedStyle(one, '::before').opacity),
    )
  // What somebody has typed isn't copied along.
  const typed = from.querySelectorAll<HTMLInputElement>('input, textarea')
  copy
    .querySelectorAll<HTMLInputElement>('input, textarea')
    .forEach((one, nth) => (one.value = typed[nth]!.value))
}

/** Gives back what ends last. `way` is 1 on the way to something and -1 on the way back: then everything moves down instead of up. */
export function leave(copy: HTMLElement, way: 1 | -1, pace = PAGE) {
  const all = pieces(copy)
  // The ones nearest to what comes go last, but one only feels that, nobody has to wait for it.
  const step = Math.min(8, 50 / all.length)
  let end: Animation | undefined
  // First look at all of them, then move them. The other way round, every look would work out the page again.
  const before = all.map(seen)
  lines(copy, 0, { duration: pace.goes, fill: 'both' })
  const goes = going(copy).map((one) => [one, seen(one).opacity] as const)
  for (const [one, opacity] of goes)
    one.animate(
      { opacity: [opacity, '0'] },
      { duration: pace.goes, easing: 'ease-in', fill: 'both' },
    )
  all.forEach((one, nth) => {
    const was = before[nth]!
    const from = way > 0 ? nth : all.length - 1 - nth
    const time = { duration: pace.goes, delay: from * step, fill: 'both' as const }
    one.animate({ filter: [was.filter, GONE.filter] }, { ...time, easing: 'ease-out' })
    one.animate(
      { translate: [was.translate, `0 ${-way * pace.rise}px`] },
      { ...time, easing: 'ease-in' },
    )
    const fades = one.animate({ opacity: [was.opacity, '0'] }, { ...time, easing: 'ease-in' })
    if (from === all.length - 1) end = fades
  })
  return end
}

/** `but` stays as it is, because it moves in some other way or was there before. */
export function come(
  root: HTMLElement,
  way: 1 | -1,
  pace = way > 0 ? PAGE : BACK,
  but: (Element | null)[] = [],
) {
  if (still()) return
  lines(root, 1, { duration: pace.comes, delay: pace.first, fill: 'backwards' })
  const room = (root.closest('.dialog, .menu, .paper') ?? root).getBoundingClientRect()
  const all = pieces(root).filter(
    (one) =>
      !but.includes(one) &&
      // Nobody sees what one would have to scroll to.
      one.getBoundingClientRect().top < Math.max(room.bottom, innerHeight),
  )
  let sum = 0
  const at = all.map((one) => {
    const mine = sum
    sum += one.matches(QUICK) ? 0.5 : 1
    return mine
  })
  const step = Math.min(pace.step, pace.most / Math.max(1, at.at(-1) ?? 1))
  all.forEach((one, nth) => {
    const when = pace.first + at[nth]! * step
    appear(one, one.closest('.menu-base') ? Math.max(pace.base, when) : when, way, pace)
  })
}

/** Solid while it is still out of focus, so one never sees a sharp ghost of it. */
export function appear(one: HTMLElement, delay: number, way: 1 | -1, pace = PAGE) {
  const time = { duration: pace.comes, delay, fill: 'backwards' as const }
  one.animate({ filter: [GONE.filter, 'blur(0)'] }, { ...time, easing: FOCUS })
  one.animate({ translate: [`0 ${way * pace.rise}px`, '0 0'] }, { ...time, easing: EASE })
  one.animate({ opacity: [0, 1] }, { ...time, duration: pace.comes / 3 })
}

/** What would fade in by itself when it is drawn for the first time doesn't have to: it comes with all the others. */
export function calm(root: HTMLElement) {
  for (const run of root.getAnimations({ subtree: true })) {
    const { duration, iterations } = run.effect!.getComputedTiming()
    if (!(run instanceof CSSAnimation) || run.timeline !== document.timeline) continue
    if (iterations !== Infinity && Number(duration) < 1000) run.finish()
  }
}
