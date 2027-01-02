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

type Pose = { x: number; w: number }
export type CardStart = Pose & { velocity?: number }

const pose = (tab: HTMLElement): Pose => ({ x: tab.offsetLeft, w: tab.offsetWidth })
const clamp = (x: number, low = 0, high = 1) => Math.max(low, Math.min(x, high))

let card: { run: Animation; time: number; frame: (t: number) => Pose } | undefined

/** Sample the moving center before React changes the selected mailbox. */
export function cardAt(tab: HTMLElement): CardStart {
  if (!card) return pose(tab)
  const { run, time, frame } = card
  const t = clamp(Number(run.currentTime ?? 0) / time)
  if (t === 1) return pose(tab)
  const a = frame(t)
  const b = frame(Math.max(0, t - 0.005))
  return { ...a, velocity: (a.x - b.x + (a.w - b.w) * 0.5) / (0.005 * time) }
}

// Overlap each fixed 15px end by a pixel so fractional translations never open a seam.
const transforms = ({ x, w }: Pose) => [
  `translate3d(${x}px,0,0)`,
  `translate3d(${x + 14}px,0,0) scaleX(${(w - 28) / 32})`,
  `translate3d(${x + w - 15}px,0,0)`,
]

/** Coast. Sample the browser's curve once per keyframe, then let the compositor play it. */
export function slideCard(row: HTMLElement, tab: HTMLElement, from: CardStart) {
  if (still()) return
  const to = pose(tab)
  const dist = to.x + to.w / 2 - from.x - from.w / 2
  const length = Math.abs(dist)
  const interrupted = from.velocity !== undefined
  const time = 300 * (1 + clamp((length - 90) / 1200, 0, 0.24)) * (interrupted ? 0.84 : 1)
  const effect = new KeyframeEffect(null, null, {
    duration: 1000,
    fill: 'both',
    easing: 'cubic-bezier(0.534, 0.211, 0.216, 1)',
  })
  const clock = new Animation(effect)
  const ease = (t: number) => {
    clock.currentTime = t * 1000
    return effect.getComputedTiming().progress!
  }
  const gain = clamp((from.velocity ?? 0) * time, -length * 2.7, length * 2.7)
  const initial = (dist * (ease(0.005) - ease(0))) / 0.005
  const carry = interrupted ? (gain - initial) * 0.84 : 0
  const stretch = Math.min(1, length / 72)
  function frame(t: number) {
    const p = ease(t)
    const widthAt = ease(clamp(t - 0.12 * t * (1 - t) * 1.8))
    const w = Math.max(
      32,
      from.w + (to.w - from.w) * widthAt + stretch * 16 * t ** 2 * (1 - t) ** 2,
    )
    const x = from.x + (from.w - w) / 2 + dist * p + carry * t * (1 - t) ** 5
    return { x, w }
  }

  const count = Math.ceil(time / 4)
  const keys = Array.from({ length: count + 1 }, (_, i) => transforms(frame(i / count)))
  const surface = document.createElement('span')
  surface.className = 'mailbox-surface'
  surface.setAttribute('aria-hidden', 'true')
  row.append(surface)
  const runs = [0, 1, 2].map((i) => {
    const part = document.createElement('i')
    surface.append(part)
    return part.animate({ transform: keys.map((k) => k[i]!) }, { duration: time, fill: 'both' })
  })
  const run = runs[0]!
  card = { run, time, frame }
  function stop() {
    if (card?.run !== run) return
    card = undefined
    for (const animation of runs) animation.cancel()
    surface.remove()
  }
  run.onfinish = run.oncancel = stop
  return stop
}
