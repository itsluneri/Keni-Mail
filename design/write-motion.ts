import { CLEAR, still } from './motion.ts'

const duration = 500
const stagger = 32
const delay = 19.5
const rise = 20
const start = 0.737
const overshoot = 0.016
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const out = (x: number) => 1 - (1 - clamp(x)) ** 4

// Sample the spring every 5ms, including its peak at 295ms.
function play(element: Element, frame: (p: number) => Keyframe, wait = 0) {
  return element.animate(
    Array.from({ length: 101 }, (_, i) => frame(i / 100)),
    {
      duration,
      delay: wait,
      fill: 'backwards',
    },
  )
}

function focus(x: number) {
  const radius = 5 * (1 - x) ** 2.2
  return radius > 0.02 ? `blur(${radius}px)` : 'none'
}

function lift(element: Element, distance: number, wait: number) {
  return play(
    element,
    (p) => ({
      opacity: out(p * 3),
      translate: `0 ${distance * (1 - out(p))}px`,
    }),
    wait,
  )
}

export function openComposer(box: HTMLElement) {
  return [
    play(box, (p) => {
      const t = clamp((p - 0.59) / 0.41)
      const scale =
        start + (1 - start + overshoot) * out(p / 0.59) - overshoot * t * t * (3 - 2 * t)
      return { transform: `translateY(${rise * (1 - out(p * 1.35))}px) scale(${scale})` }
    }),
    play(box.querySelector('.write-face')!, (p) => ({ filter: focus(p) })),
    lift(box.querySelector('.write-row')!, rise * 0.45, stagger),
    lift(box.querySelector('.write-base')!, rise * 0.6, stagger * 2),
  ]
}

/** Keep the whole sheet together, even when closed partway through its entrance. */
export function closeComposer(box: HTMLElement, opening: Animation[], gone: () => void) {
  for (const run of opening) if (run.playState === 'running') run.pause()
  const pose = getComputedStyle(box).transform
  const current = new DOMMatrixReadOnly(pose === 'none' ? undefined : pose)
  const duration = 200
  const hold = 33
  // An early close can catch the sheet below 95%. Don't shrink it any further.
  const end = `translateY(${current.f + 18}px) scale(${Math.min(current.a, 0.95)})`
  const motion = box.animate(
    { transform: [pose, end], filter: ['blur(0px)', 'blur(8px)'] },
    { duration, easing: 'cubic-bezier(0.553, 0.42, 0.763, 0.237)', fill: 'forwards' },
  )
  const fade = box.animate(
    { opacity: [1, 0] },
    {
      duration: duration - hold,
      delay: hold,
      easing: 'cubic-bezier(0.36, 0, 0.54, 1)',
      fill: 'forwards',
    },
  )
  fade.onfinish = gone
  return () => {
    fade.onfinish = null
    fade.cancel()
    motion.cancel()
    for (const run of opening) run.cancel()
  }
}

const SUGGEST = 'suggest'
export function openSuggestions(list: HTMLElement, elapsed: number) {
  if (still()) return
  const wait = Math.max(0, delay - elapsed)
  for (const old of list.getAnimations({ subtree: true })) if (old.id === SUGGEST) old.cancel()
  const runs = [
    play(
      list,
      (p) => ({
        transform: `translateY(${rise * (1 - out(p))}px) scale(${1 - 0.16 * (1 - out(p))})`,
        filter: focus(p),
      }),
      wait,
    ),
    ...Array.from(list.children, (row, i) => lift(row, rise, wait + i * stagger)),
  ]
  for (const run of runs) run.id = SUGGEST
  // Closed while it still opens, it fades the way it is, instead of being all there and sharp first.
  return () => runs.forEach((run) => run.playState === 'running' && run.pause())
}

// Blur along the flight path only. Feather the exit at the inbox boundary.
export function flyOut(box: HTMLElement, gone: () => void) {
  const bottom = box.getBoundingClientRect().bottom - box.parentElement!.getBoundingClientRect().top
  const height = box.offsetHeight
  const distance = bottom + 180
  // Extend the mask past the element to include the blur and shadow.
  box.style.mask =
    'linear-gradient(transparent 8px, #0002 46px, #000c 128px, black 180px) center top / 140% calc(100% + 540px) no-repeat no-clip'
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const id = 'flight-' + crypto.randomUUID()
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = `<defs><filter id="${id}" x="-10%" y="-70%" width="120%" height="240%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 0"/></filter></defs>`
  document.body.append(svg)
  const blur = svg.querySelector('feGaussianBlur')!
  box.style.filter = `url(#${id})`
  const started = performance.now()
  let frame: number
  function move(now: number) {
    const p = clamp((now - started) / 440)
    const dip = 7 * Math.sin((clamp(p / 0.16) * Math.PI) / 2) ** 2
    const t = clamp((p - 0.16) / 0.84)
    const travel = t * t * (0.32 + 0.68 * t)
    const y = dip - (distance + 7) * travel
    const scale = 1 - 0.08 * t * t
    box.style.translate = `0 ${y}px`
    box.style.scale = String(scale)
    // Counter the bottom-anchored transform so the fade stays put as the mail moves.
    box.style.maskPosition = `center ${Math.max(-200, height - (bottom + y) / scale)}px`
    blur.setAttribute('stdDeviation', '0 ' + Math.min(54, 18 * t + 52 * t * t))
    if (p < 1) frame = requestAnimationFrame(move)
    else gone()
  }
  frame = requestAnimationFrame(move)
  return () => {
    cancelAnimationFrame(frame)
    svg.remove()
    box.style.mask = ''
    box.style.filter = box.style.translate = box.style.scale = ''
  }
}

// Ignore the opening scale, which can still be running on the first click.
export function composerBounds(box: HTMLElement) {
  const style = getComputedStyle(box)
  return {
    left: parseFloat(style.left) + (parseFloat(style.translate) || 0),
    width: style.width,
    height: style.height,
  }
}

// Dial's elastic curves include the entire overshoot and return.
const expand = `linear(0, 0.0018 2.25%, 0.0074 4.38%, 0.0171 6.5%, 0.0312 8.63%, 0.0499 10.75%,
  0.0733 12.88%, 0.0996 14.88%, 0.132 17%, 0.1691 19.13%, 0.2133 21.38%, 0.2622 23.63%,
  0.3153 25.87%, 0.369 28%, 0.4322 30.38%, 0.6702 38.88%, 0.7609 42.25%, 0.8081 44.13%,
  0.8496 45.88%, 0.8854 47.5%, 0.9182 49.13%, 0.9544 51.13%, 0.9854 53.13%, 1.0098 55%,
  1.0306 57%, 1.0463 59%, 1.0571 61%, 1.0637 63.13%, 1.0658 65.3%, 1.0638 69.13%,
  1.0578 73.25%, 1.047 78%, 1.01 91.63%, 1.0025 96%, 1)`
const restore = `linear(0, 0.003 1.38%, 0.0114 3%, 0.0241 4.63%, 0.042 6.38%, 0.0638 8.13%, 0.091 10%,
  0.1219 11.88%, 0.1562 13.75%, 0.1884 15.38%, 0.2226 17%, 0.3048 20.63%, 0.39 24.13%,
  0.6095 32.88%, 0.6695 35.38%, 0.7211 37.63%, 0.7749 40.13%, 0.8222 42.5%,
  0.8651 44.88%, 0.9016 47.13%, 0.9387 49.75%, 0.9684 52.25%, 0.9928 54.75%,
  1.013 57.38%, 1.0279 60%, 1.0384 62.75%, 1.0446 65.63%, 1.0467 68.8%, 1.0455 70.75%,
  1.0419 73%, 1.0177 82.75%, 1.0079 87.88%, 1.0019 93.5%, 1)`

// Measure both ends in pixels. Interpolating back to auto can move the footer
// while the editor resolves its intrinsic height. Keep the bottom fixed instead.
export function resizeComposer(box: HTMLElement, from: ReturnType<typeof composerBounds>) {
  if (still()) return []
  const to = composerBounds(box)
  const expanding = box.hasAttribute('data-expanded')
  const motion = box.animate(
    [
      { width: from.width, height: from.height, translate: `${from.left - to.left}px 0` },
      { width: to.width, height: to.height, translate: '0px 0' },
    ],
    { duration: 480, easing: expanding ? expand : restore },
  )
  const runs = [motion]
  // Keep the address popup attached to the first row as the fields settle.
  const parts = box.querySelectorAll('.write-row, .write-scroll, .write-base, .suggest')
  parts.forEach((part, index) => {
    const delay = part.matches('.suggest') ? 0 : Math.min(index, 4) * 22
    runs.push(
      part.animate(
        [
          { translate: '0 0' },
          { translate: expanding ? '0 5px' : '0 -5px', offset: 0.28 },
          { translate: '0 0' },
        ],
        { duration: 340, delay, easing: 'cubic-bezier(0.65, 0, 0.3, 1)' },
      ),
      part.animate(
        [
          { filter: 'blur(0px)', easing: 'ease-in-out' },
          { filter: 'blur(1.6px)', easing: CLEAR.easing, offset: 0.25 },
          { filter: 'blur(0px)' },
        ],
        { duration: 480, delay },
      ),
    )
  })
  return runs
}
