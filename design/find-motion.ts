/** The one movement of the search, the same as the line below the accounts: a soft start, a long soft stop. */
export const CURVE = 'cubic-bezier(0.3, 0, 0.1, 1)'
const TIME = 340
const CALM = { duration: TIME, easing: CURVE }

/** How a list comes in: with the card, one step further, one step back, or while typing. */
export type Way = 'open' | 'on' | 'back' | 'type'

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The next list slides in as one. While typing it is just there. */
export function enter(list: HTMLElement, way: Way) {
  if (still() || way === 'open' || way === 'type') return
  const from = way === 'on' ? '14px 0' : '-14px 0'
  list.animate({ translate: [from, '0 0'] }, { duration: TIME, easing: CURVE })
  list.animate({ opacity: [0, 1] }, { duration: 160, delay: 40, fill: 'backwards' })
}

/** The old list fades out as a picture of itself. What was picked is on its way into the bar already. */
export function leave(list: HTMLElement, way: 'on' | 'back', picked?: Element) {
  if (still()) return
  const copy = list.cloneNode(true) as HTMLElement
  copy.inert = true
  copy.classList.add('leaving')
  if (picked) copy.children[Array.from(list.children).indexOf(picked)]?.classList.add('gone')
  list.after(copy)
  copy.animate(
    { opacity: [1, 0], translate: ['0 0', way === 'on' ? '-10px 0' : '10px 0'] },
    { duration: 90, easing: 'ease-out', fill: 'forwards' },
  ).onfinish = () => copy.remove()
}

/** Where everything in the bar stands right now, also while it still moves. */
export function look(line: HTMLElement) {
  return new Map(Array.from(line.children).map((child) => [child, child.getBoundingClientRect()]))
}

/** Everything in the bar glides from where it stood to where it belongs now. */
export function settle(line: HTMLElement, before: Map<Element, DOMRect>, how = CALM) {
  if (still()) return
  for (const child of line.children) {
    const was = before.get(child)
    if (!was) continue
    for (const old of child.getAnimations()) if (old.id === 'glide') old.cancel()
    glide(child, was, how)
    // The gray behind a tag grows with it, instead of being there all at once.
    const now = child.getBoundingClientRect()
    if (was.width < now.width)
      child
        .querySelector('.tag-back')
        ?.animate(
          { scale: [`${was.width / now.width} 1`, '1 1'] },
          { duration: TIME, easing: CURVE },
        )
  }
}

/** From one place on the screen to its own. */
export function glide(what: Element, from: DOMRect, how = CALM, to = what.getBoundingClientRect()) {
  if (still()) return
  const x = from.left - to.left
  const y = from.top + from.height / 2 - to.top - to.height / 2
  if (Math.abs(x) + Math.abs(y) < 0.5) return
  what.animate({ translate: [`${x}px ${y}px`, '0 0'] }, { ...how, id: 'glide' })
}

/** A removed tag fades at its old place, below the others that close the gap over it. */
export function vanish(tag: HTMLElement) {
  if (still()) return
  const copy = tag.cloneNode(true) as HTMLElement
  copy.inert = true
  copy.removeAttribute('data-tag')
  copy.removeAttribute('aria-current')
  copy.style.cssText = `position: absolute; left: ${tag.offsetLeft}px; top: ${tag.offsetTop}px; z-index: -1; pointer-events: none`
  tag.parentElement!.append(copy)
  copy.animate(
    { opacity: [1, 0], scale: [1, 0.92] },
    { duration: 140, easing: 'ease-out', fill: 'forwards' },
  ).onfinish = () => copy.remove()
}
