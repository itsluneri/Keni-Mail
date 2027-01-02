/** The ways things move, the same as in shape.css. There are no others, so everything feels like one piece. */

/** Opens, folds, grows or gets another place: a soft start and a long soft stop. */
export const MOVE = { duration: 300, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' }

/** Answers the mouse: sets off right away. */
export const TOUCH = { duration: 300, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' }

/** One word rolls over to another: a soft start, a little too far and gently back. */
export const ROLL = {
  duration: 620,
  easing:
    'linear(0, 0.03, 0.106, 0.21, 0.33, 0.453, 0.572, 0.681, 0.777, 0.858, 0.924, 0.975, 1.014, 1.04, 1.057, 1.066, 1.068, 1.066, 1.061, 1.054, 1.046, 1.037, 1.029, 1.022, 1.015, 1.01, 1.005, 1.002, 0.999, 0.997, 1)',
}

/** Back into focus. One only sees the last two pixels of a blur go, so most of the time is for those. */
export const CLEAR = { duration: 420, easing: 'cubic-bezier(0.2, 0.2, 0.2, 1)' }

/** Whatever comes or goes without moving. */
export const FADE = { duration: 150, easing: 'ease' }

/** One page makes room for the next. It sets off right away and takes its time to stop. */
export const TURN = { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }

/** What stands on something that grows comes in its second half, once there is room for it. */
export const LATE = { ...FADE, delay: 150, fill: 'backwards' } as const

/** What is in something that opens comes up into its place, one line after the other from top to bottom. */
const RISE = {
  from: 16,
  duration: 500,
  easing: 'cubic-bezier(0.18, 0.53, 0.074, 0.983)',
  fade: 120,
  stagger: 50,
}

/** One that opens again while it still folds goes on from where its lines are right now. */
export function rise(box: Element, was?: Element | null) {
  if (still()) return
  const before = was?.isConnected
    ? Array.from(was.children, (line) => {
        const { opacity, translate } = getComputedStyle(line)
        return { opacity: Number(opacity), translate }
      })
    : []
  Array.from(box.children).forEach((line, i) => {
    const { opacity, translate } = before[i] ?? { opacity: 0, translate: `0 ${RISE.from}px` }
    const delay = before.length ? 0 : i * RISE.stagger
    const { duration, easing, fade } = RISE
    line.animate({ translate: [translate, '0 0'] }, { duration, easing, delay, fill: 'backwards' })
    line.animate({ opacity: [opacity, 1] }, { ...FADE, duration: fade, delay, fill: 'backwards' })
  })
}

/** How long the first start needs until nobody sees it any more. */
export const GREETED = 900

/** How far MOVE is after a part of its time, worked out like the browser does it. */
function along(part: number) {
  const at = (t: number, a: number, b: number) =>
    3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  let [low, high] = [0, 1]
  for (let i = 0; i < 18; i++) {
    const t = (low + high) / 2
    if (at(t, 0.3, 0.1) < part) low = t
    else high = t
  }
  return at((low + high) / 2, 0, 1)
}

/** Words that make room for others in the same place, and those that come after them. One never reads both at once. */
export const LEAVE = { duration: 90, easing: 'ease-out' }
export const NEXT = { duration: 180, easing: 'ease-out', delay: 80, fill: 'backwards' } as const

const scrolls = new WeakMap<Element, number>()
/** Scrolls in the same movement in which something opens, not after it. */
export function scrollTo(room: Element, top: number) {
  cancelAnimationFrame(scrolls.get(room) ?? 0)
  if (still()) return void (room.scrollTop = top)
  const start = performance.now()
  let from: number | undefined
  const step = (now: number) => {
    from ??= room.scrollTop
    const part = Math.min(1, Math.max(0, (now - start) / MOVE.duration))
    room.scrollTop = from + (top - from) * along(part)
    if (part < 1) scrolls.set(room, requestAnimationFrame(step))
  }
  scrolls.set(room, requestAnimationFrame(step))
}

/** Somebody doesn't want things to move, or nobody can see it. */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden
