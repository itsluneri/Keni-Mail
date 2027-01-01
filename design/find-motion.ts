import { FADE, MOVE, still, TURN } from './motion.ts'

/** How something new comes in: with the card, one step further, one step back, or while typing. */
export type Way = 'open' | 'on' | 'back' | 'type'

/** One thing takes the place of another: a mailbox, a mail, a month, a picture. The new one slides in from the side
    it is on, the further the wider it is. While typing it is just there. */
export function enter(what: HTMLElement, way: Way, along: 'x' | 'y' = 'x') {
  if (still() || way === 'open' || way === 'type') return
  const far = along === 'x' ? Math.min(48, Math.max(12, what.offsetWidth * 0.07)) : 12
  const by = way === 'on' ? far : -far
  const from = along === 'x' ? `${by}px 0` : `0 ${by}px`
  what.animate({ translate: [from, '0 0'] }, along === 'x' ? TURN : MOVE)
  what.animate({ opacity: [0, 1] }, FADE)
}

/** The same, and the last one is pushed out to the other side. React has taken that one off the page already, so it
    comes back for this moment. It is gone before one could read the new one through it. */
export function push(what: HTMLElement, way: Way, last: HTMLElement | undefined, top = 0) {
  if (still() || way === 'open' || way === 'type') return
  if (!last || last.isConnected) return enter(what, way)
  last.inert = true
  last.removeAttribute('id')
  for (const one of last.querySelectorAll('[id]')) one.removeAttribute('id')
  last.dataset.goes = ''
  what.parentElement!.append(last)
  if (top) last.scrollTop = top
  const far = Math.min(48, Math.max(12, what.offsetWidth * 0.07))
  const by = way === 'on' ? far : -far
  const out = { duration: 110, easing: 'cubic-bezier(0.3, 0, 0.8, 0.6)', fill: 'forwards' as const }
  last.animate({ translate: ['0 0', `${-by}px 0`], opacity: [1, 0] }, out).onfinish = () =>
    last.remove()
  const late = { delay: 90, fill: 'backwards' as const }
  what.animate({ translate: [`${by}px 0`, '0 0'] }, { ...TURN, ...late })
  what.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease', ...late })
}

/** Where everything in the bar stands right now, also while it still moves. */
export function look(line: HTMLElement) {
  return new Map(Array.from(line.children).map((child) => [child, child.getBoundingClientRect()]))
}

/** Everything in the bar glides from where it stood to where it belongs now. */
export function settle(line: HTMLElement, before: Map<Element, DOMRect>, how = MOVE) {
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
        ?.animate({ scale: [`${was.width / now.width} 1`, '1 1'] }, how)
  }
}

/** From one place on the screen to its own. */
export function glide(what: Element, from: DOMRect, how = MOVE, to = what.getBoundingClientRect()) {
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
  copy.animate({ opacity: [1, 0] }, { ...FADE, fill: 'forwards' }).onfinish = () => copy.remove()
}
