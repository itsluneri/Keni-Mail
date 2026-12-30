import { FOLLOW } from './drag.ts'
import { enter, glide } from './find-motion.ts'

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden

const parts = (sheet: HTMLElement) =>
  sheet.querySelectorAll<HTMLElement>('.mail:not([inert]), .day:not([inert])')

/** Where every mail stands, also while it still moves. */
export const stand = (sheet: HTMLElement) =>
  new Map(Array.from(parts(sheet), (part) => [part, part.getBoundingClientRect()]))

/** What is gone fades out where it was, what is new fades in, and everything else glides. */
export function play(sheet: HTMLElement, before: Map<HTMLElement, DOMRect>) {
  if (still()) return
  const all = Array.from(parts(sheet))
  for (const part of all)
    for (const old of part.getAnimations()) if (old.id === 'glide') old.cancel()

  // First look at everything, then move it. The other way round, every look would cost a layout.
  const view = sheet.parentElement!.getBoundingClientRect()
  const base = sheet.getBoundingClientRect()
  const seen = (box: DOMRect) => box.bottom > view.top - 60 && box.top < view.bottom + 60
  const now = new Map(all.map((part) => [part, part.getBoundingClientRect()]))

  for (const [part, was] of before) {
    const box = now.get(part)
    if (box) {
      if (box.top !== was.top && (seen(box) || seen(was))) glide(part, was, FOLLOW, box)
    } else if (seen(was)) {
      part.inert = true
      part.removeAttribute('id')
      part.style.cssText = `position: absolute; left: ${was.left - base.left}px; top: ${was.top - base.top}px; width: ${was.width}px; z-index: -1; margin: 0`
      sheet.append(part)
      part.animate(
        { opacity: [1, 0] },
        { duration: 120, easing: 'ease-out', fill: 'forwards' },
      ).onfinish = () => part.remove()
    }
  }
  for (const [part, box] of now) {
    if (before.has(part) || !seen(box)) continue
    part.animate(
      { opacity: [0, 1] },
      { duration: 200, delay: 60, easing: 'ease', fill: 'backwards' },
    )
    if (part.classList.contains('mail')) glow(part)
  }
}

/** Its card is blue for a moment, so one sees which mail is new here, or came back. */
function glow(mail: HTMLElement) {
  const blue = { backgroundColor: '#eceffb', scale: 1 }
  const run = mail.animate(
    [
      { ...blue, opacity: 1 },
      { ...blue, opacity: 1, offset: 0.35 },
      { ...blue, opacity: 0 },
    ],
    { duration: 1600, easing: 'ease', pseudoElement: '::before' },
  )
  // The mouse on it wants to see its own card.
  mail.addEventListener('pointerenter', () => run.cancel(), { once: true })
}

export type Way = 'on' | 'back' | 'type'

/** Another mailbox: the old list goes to one side as a whole and fades, the new one comes in from the other. */
export function goes(list: HTMLElement, way: Way, done: () => void) {
  if (still() || way === 'type') return done()
  list.animate(
    { opacity: [1, 0], translate: ['0 0', way === 'on' ? '-10px 0' : '10px 0'] },
    { duration: 90, easing: 'ease-out', fill: 'forwards' },
  ).onfinish = done
}

export function comes(list: HTMLElement, way: Way) {
  // Somebody went back so fast that it was still on its way out.
  for (const old of list.getAnimations()) old.cancel()
  if (!still()) enter(list, way)
}
