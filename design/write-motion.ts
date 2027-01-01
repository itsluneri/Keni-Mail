import { still } from './motion.ts'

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
  return element.animate(Array.from({ length: 101 }, (_, i) => frame(i / 100)), {
    duration, delay: wait, fill: 'backwards',
  })
}

function focus(x: number) {
  const radius = 5 * (1 - clamp(x) ** 2) ** 3
  return radius > 0.02 ? `blur(${radius}px)` : 'none'
}

function lift(element: Element, distance: number, wait: number) {
  return play(element, p => ({
    opacity: out(p * 3),
    translate: `0 ${distance * (1 - out(p))}px`,
  }), wait)
}

export function openComposer(box: HTMLElement) {
  return [
    play(box, p => {
      const t = clamp((p - 0.59) / 0.41)
      const scale = start + (1 - start + overshoot) * out(p / 0.59) - overshoot * t * t * (3 - 2 * t)
      return { transform: `translateY(${rise * (1 - out(p * 1.35))}px) scale(${scale})` }
    }),
    play(box.querySelector('.write-face')!, p => ({ filter: focus(p * 1.32) })),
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

export function openSuggestions(list: HTMLElement, elapsed: number) {
  if (still()) return
  const wait = Math.max(0, delay - elapsed)
  const runs = [
    play(list, p => ({
      transform: `translateY(${rise * (1 - out(p))}px) scale(${1 - 0.16 * (1 - out(p))})`,
      filter: focus(p * 1.2),
    }), wait),
    ...Array.from(list.children, (row, i) => lift(row, rise, wait + i * stagger)),
  ]
  return () => runs.forEach(run => run.cancel())
}

// Blur along the flight path only. Feather the exit at the inbox boundary.
export function flyOut(box: HTMLElement, gone: () => void) {
  const bottom = box.getBoundingClientRect().bottom - box.parentElement!.getBoundingClientRect().top
  const height = box.offsetHeight
  const distance = bottom + 180
  // Extend the mask past the element to include the blur and shadow.
  box.style.mask = 'linear-gradient(transparent 8px, #0002 46px, #000c 128px, black 180px) center top / 140% calc(100% + 540px) no-repeat no-clip'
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
    const dip = 7 * Math.sin(clamp(p / 0.16) * Math.PI / 2) ** 2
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
