import { enter, glide } from './find-motion.ts'
import { FADE, LATE, MOVE, still } from './motion.ts'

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
      const moved = box.top !== was.top || box.left !== was.left
      if (moved && (seen(box) || seen(was))) glide(part, was, MOVE, box)
    } else if (seen(was)) {
      part.inert = true
      part.removeAttribute('id')
      part.style.cssText = `position: absolute; left: ${was.left - base.left}px; top: ${was.top - base.top}px; width: ${was.width}px; z-index: -1; margin: 0`
      sheet.append(part)
      part.animate({ opacity: [1, 0] }, { ...FADE, fill: 'forwards' }).onfinish = () =>
        part.remove()
    }
  }
  for (const [part, box] of now) {
    if (before.has(part) || !seen(box)) continue
    part.animate({ opacity: [0, 1] }, LATE)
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

/** All there is, next to an open mail, over its edge for a moment, or waiting below it. */
export type Place = 'full' | 'docked' | 'near' | 'away'

export const isSlim = (place: Place) => place === 'docked' || place === 'near'

const DRAWER = 'drawer'
/** The same as for its button in letter.css. */
const DRAW = { duration: 460, easing: 'cubic-bezier(0.25, 0.9, 0.25, 1)' }

/** The list goes to another place. When a mail opens, that covers it at once, so there is nothing to do. */
export function goesTo(list: HTMLElement, from: Place, to: Place, wide: number) {
  if (still() || from === to) return
  // It may still be on its way, and then it goes on from there.
  const last = list.getAnimations().filter(({ id }) => id === DRAWER)
  const at = last.length ? Number.parseFloat(getComputedStyle(list).translate) || 0 : undefined
  for (const run of last) run.cancel()
  const outside = -wide - 32
  if (to === 'full') enter(list, 'back')
  else if (from === 'away' && isSlim(to)) {
    list.animate({ translate: [`${at ?? outside}px 0`, '0 0'] }, { ...DRAW, id: DRAWER })
  } else if (isSlim(from) && to === 'away') {
    // It keeps its size and its shadow, and stays on top until it is outside.
    const kept = {
      visibility: 'visible',
      width: `${wide}px`,
      zIndex: 5,
      boxShadow: '1px 0 0 #e4e4e7, 0 16px 40px rgb(0 0 0 / 13%)',
    }
    list.animate(
      [
        { ...kept, translate: `${at ?? 0}px 0` },
        { ...kept, translate: `${outside}px 0` },
      ],
      { ...MOVE, id: DRAWER },
    )
  } else if (from === 'full' && isSlim(to))
    // Narrow it is another layout. That fades in on white, instead of jumping there.
    list.firstElementChild!.animate({ opacity: [0, 1] }, FADE)
}
