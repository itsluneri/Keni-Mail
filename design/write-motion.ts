import { still } from './motion.ts'

const duration = 500
const stagger = 32
const delay = 19.5
const rise = 20
const start = 0.737
const overshoot = 0.016
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const out = (x: number) => 1 - (1 - clamp(x)) ** 4

// Sample the spring every 5ms, including its peak at 295ms. The browser can
// then reverse an interrupted entrance without restarting it.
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
