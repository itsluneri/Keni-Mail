import { glide } from './find-motion.ts'
import { FADE, LATE, LEAVE, MOVE, NEXT, still, TURN } from './motion.ts'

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

  const gone: HTMLElement[] = []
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
      gone.push(part)
    }
  }
  // They may still be coming in, and then they go from there.
  const looks = gone.map((part) => getComputedStyle(part).opacity)
  gone.forEach((part, nth) => {
    part.animate({ opacity: [looks[nth]!, '0'] }, { ...FADE, fill: 'forwards' }).onfinish = () =>
      part.remove()
  })
  for (const [part, box] of now) {
    if (before.has(part) || !seen(box)) continue
    part.animate({ opacity: [0, 1] }, LATE)
    if (part.classList.contains('mail')) glow(part)
  }
}

/** Its card is blue for a moment, so one sees which mail is new here, or came back. */
function glow(mail: HTMLElement) {
  const blue = { backgroundColor: 'var(--blue-soft)', scale: 1 }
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
/** It sets off gently and is fastest where it leaves, so nobody waits for its end. */
const GO = { duration: 220, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)' }
const DRAW = { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
/** What is in the drawer glides in after it, one line after the other, and gets clear on the way. */
const LINE = { duration: 500, easing: DRAW.easing }
const CLEAR = { duration: 280, easing: 'ease-out' }
/** From the seventh line on they all come together, so a long list doesn't take longer. */
const [WAIT, STEP, LINES] = [40, 26, 7]

/** Only what one can see right now moves. The rest of the list is just there. */
function cascade(list: HTMLElement) {
  const view = list.getBoundingClientRect()
  const lines = Array.from(
    list.querySelectorAll<HTMLElement>('.above > *, .day, .mail, .list-empty'),
  ).filter((line) => {
    const { top, bottom } = line.getBoundingClientRect()
    return !line.inert && bottom > view.top && top < view.bottom
  })
  for (const [i, line] of lines.entries()) {
    const when = { delay: WAIT + Math.min(i, LINES - 1) * STEP, fill: 'backwards' } as const
    line.animate([{ offset: 0, translate: '-32px 0' }], { ...LINE, ...when })
    line.animate([{ offset: 0, opacity: 0, filter: 'blur(3px)' }], { ...CLEAR, ...when })
  }
}

const AWAY = 'away'
/** The list goes to another place. When a mail opens, that covers it at once, so there is nothing to do. */
export function goesTo(list: HTMLElement, from: Place, to: Place, wide: number) {
  if (still() || from === to) return
  // It may still be on its way, and then it goes on from there.
  const pin = list.parentElement!.querySelector('.pin')
  const last = [list, pin].flatMap(
    (one) => one?.getAnimations().filter(({ id }) => id === DRAWER) ?? [],
  )
  const at = last.length ? Number.parseFloat(getComputedStyle(list).translate) || 0 : undefined
  for (const run of last) run.cancel()
  const outside = -wide - 32
  const { opacity } = getComputedStyle(list)
  // Its words are gone before those of the mail come, and the other way round.
  if (from === 'full' && to === 'away')
    list.animate(
      { visibility: ['visible', 'visible'], opacity: [opacity, '0'] },
      { ...LEAVE, id: AWAY },
    )
  else if (from === 'away' && to === 'full') {
    const leaving = list.getAnimations().some(({ id }) => id === AWAY)
    list.animate([{ opacity: leaving ? opacity : 0, offset: 0 }], NEXT)
  } else if (from === 'away' && isSlim(to)) {
    for (const one of [list, pin])
      one?.animate({ translate: [`${at ?? outside}px 0`, '0 0'] }, { ...DRAW, id: DRAWER })
    // Caught on its way out, everything in it can still be seen, so that stays.
    if (at === undefined) cascade(list)
  } else if (isSlim(from) && to === 'away') {
    // It keeps its size and its shadow, and stays on top until it is outside.
    const kept = {
      visibility: 'visible',
      width: `${wide}px`,
      zIndex: 5,
      boxShadow: '1px 0 0 var(--hair-2), 0 16px 40px rgb(0 0 0 / 13%)',
    }
    list.animate(
      [
        { ...kept, translate: `${at ?? 0}px 0` },
        { ...kept, translate: `${outside}px 0` },
      ],
      { ...GO, id: DRAWER },
    )
    const seen = { visibility: 'visible' }
    pin?.animate(
      [
        { ...seen, translate: `${at ?? 0}px 0` },
        { ...seen, translate: `${outside}px 0` },
      ],
      { ...GO, id: DRAWER },
    )
  }
}

/** Where something in the list stands. Of a mail that is its name, as far as one can see it. */
type Spots = Map<HTMLElement, number>

/** What is in the list, right before it gets narrow or wide. */
export type Shape = { spots: Spots; rest: HTMLElement; copies: Map<HTMLElement, HTMLElement> }

const WORDS = '.mail-what, .mail-side, .mail-end, .mail-do, .strip > .tab'

function spotsOf(list: HTMLElement) {
  const view = list.getBoundingClientRect()
  const spots: Spots = new Map()
  const seen = new Map<HTMLElement, DOMRect>()
  for (const part of list.querySelectorAll<HTMLElement>('.mail:not([inert]), .day, .strip')) {
    const box = part.getBoundingClientRect()
    const near = box.bottom > view.top - 60 && box.top < view.bottom + 60
    const who = near && part.querySelector('.mail-who')
    spots.set(part, (who ? who.getBoundingClientRect() : box).top)
    if (near) seen.set(part, box)
  }
  return { view, spots, seen }
}

/** Remembers the list, and takes a picture of its words: they have another place in the other layout. */
export function shapeOf(list: HTMLElement): Shape | undefined {
  if (still()) return
  const { view, spots, seen } = spotsOf(list)
  const rest = list.cloneNode(false) as HTMLElement
  const sheet = list.firstElementChild!.cloneNode(false) as HTMLElement
  const copies: Shape['copies'] = new Map()
  for (const [part, box] of seen) {
    if (part.matches('.day')) continue
    const copy = part.cloneNode(true) as HTMLElement
    copy.style.cssText = `position: absolute; left: ${box.left - view.left}px; top: ${box.top - view.top}px; width: ${box.width}px; height: ${box.height}px; margin: 0`
    // They may still be on their way in.
    const words = part.querySelector(WORDS)
    if (words) copy.style.opacity = getComputedStyle(words).opacity
    copies.set(part, copy)
    sheet.append(copy)
  }
  for (const one of [rest, ...sheet.querySelectorAll('[id]')]) one.removeAttribute('id')
  for (const name of ['role', 'aria-activedescendant', 'tabindex']) rest.removeAttribute(name)
  rest.dataset.rest = ''
  rest.inert = true
  rest.ariaHidden = 'true'
  rest.append(sheet)
  return { spots, rest, copies }
}

/** The list gets narrow or wide. Logos, names and days glide to their new line. The other words never cross them:
    they fade where they are, and only then they are in their new place. The open mail stays where it is. */
export function reshape(list: HTMLElement, { spots: before, rest, copies }: Shape) {
  for (const old of list.parentElement!.querySelectorAll('.list[data-rest]')) old.remove()
  for (const part of before.keys())
    for (const run of part.getAnimations()) if (run.id === 'glide') run.cancel()

  const open = list.querySelector<HTMLElement>('.mail[data-on]')
  const stood = open && before.get(open)
  if (open && typeof stood === 'number' && copies.has(open))
    list.scrollTop += open.querySelector('.mail-who')!.getBoundingClientRect().top - stood

  const { spots, seen } = spotsOf(list)
  for (const [part, now] of spots) {
    const was = before.get(part)
    const copy = copies.get(part)
    if (!copy && !seen.has(part)) continue
    if (was === undefined) {
      part.animate([{ opacity: 0, offset: 0 }], LATE)
      continue
    }
    const y = was - now
    part.animate({ translate: [`0 ${y}px`, '0 0'] }, { ...TURN, id: 'glide' })
    copy?.animate({ translate: ['0 0', `0 ${-y}px`] }, TURN)
    for (const one of part.querySelectorAll(WORDS)) one.animate([{ opacity: 0, offset: 0 }], NEXT)
  }
  list.after(rest)
  rest.animate({ opacity: [1, 0] }, { ...LEAVE, fill: 'forwards' }).onfinish = () => rest.remove()
}
