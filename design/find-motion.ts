import { FADE, LEAVE, MOVE, NEXT, still, TOUCH, TURN } from './motion.ts'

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

const COVER = 'cover'
/** A mail comes over the list, or leaves it. Its paper only fades, so nothing looks out next to it, and what is on
    the paper moves. Each way has its own soft stop. */
export function cover(paper: HTMLElement, page: HTMLElement, on: boolean) {
  const runs = [paper, page].flatMap((one) => one.getAnimations().filter(({ id }) => id === COVER))
  // It may still be on its way, and then it goes on from there.
  const fresh = on && !runs.length
  const seen = fresh ? 0 : Number(getComputedStyle(paper).opacity)
  const x = fresh ? 32 : Number.parseFloat(getComputedStyle(page).translate) || 0
  for (const run of runs) run.cancel()
  if (still()) return
  const how = {
    id: COVER,
    delay: fresh ? NEXT.delay : 0,
    fill: on ? 'backwards' : 'forwards',
  } as const
  page.animate(
    { translate: [`${x}px 0`, on ? '0 0' : '24px 0'] },
    { ...TURN, duration: on ? TURN.duration : 280, ...how },
  )
  paper.animate({ opacity: [seen, on ? 1 : 0] }, { ...(on ? NEXT : LEAVE), ...how })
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
  // Somebody can be quicker than it came in. Then it goes from where it is, instead of lighting up once more.
  const { opacity, translate } = getComputedStyle(last)
  const far = Math.min(48, Math.max(12, what.offsetWidth * 0.07))
  const by = way === 'on' ? far : -far
  const out = { duration: 110, easing: 'cubic-bezier(0.3, 0, 0.8, 0.6)', fill: 'forwards' as const }
  last.animate({ translate: [translate, `${-by}px 0`], opacity: [opacity, '0'] }, out).onfinish =
    () => last.remove()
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

/** Reveal the selection in the search field, anchored at its final center. */
export function popTag(target: Element | null) {
  if (!target || still()) return
  target.animate(
    { scale: [0.82, 1] },
    { duration: 265, easing: 'cubic-bezier(0.2, 0.88, 0.29, 1.42)' },
  )
  target.animate({ opacity: [0, 1] }, { duration: 105, easing: 'ease-out' })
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
  // It may still be growing or on its way.
  const { opacity, scale, translate } = getComputedStyle(tag)
  Object.assign(copy.style, { scale, translate })
  tag.parentElement!.append(copy)
  copy.animate({ opacity: [opacity, '0'] }, { ...FADE, fill: 'forwards' }).onfinish = () =>
    copy.remove()
}

/** Keep the last suggestion underneath the filters until their first row is visible. */
export function restoreFilters(grid: HTMLElement, suggestion: HTMLElement) {
  if (still()) return
  suggestion.inert = true
  suggestion.style.position = 'absolute'
  suggestion.style.inset = '2px 0 auto'
  grid.before(suggestion)
  const fade = suggestion.animate({ opacity: [1, 0] }, { duration: 120, fill: 'forwards' })
  fade.onfinish = () => suggestion.remove()
  grid.animate({ opacity: [0, 1] }, { duration: 150 })
  grid.animate({ translate: ['0 4px', '0 0'] }, TOUCH)
  return () => suggestion.remove()
}

/** The sheet stays at its full width. Closing holds the entrance where it is and
    slides that entire frame away. Reopening retraces only the unfinished exit. */
export function searchMotion(panel: HTMLElement) {
  const card = panel.querySelector<HTMLElement>('.find-card')!
  const face = panel.querySelector<HTMLElement>('.find-face')!
  const line = panel.querySelector<HTMLElement>('.find-line')!
  const clamp = (x: number) => Math.max(0, Math.min(1, x))
  const smooth = (x: number) => x * x * (3 - 2 * x)
  const out = (x: number) => 1 - (1 - clamp(x)) ** 4
  const duration = 500
  const leave = 220
  let rows: { element: HTMLElement; delay: number }[] = []
  let elapsed = 0
  let exit = 0
  let frame = 0

  function slide(element: HTMLElement, progress: number, distance: number) {
    element.style.opacity = String(out(progress * 3))
    element.style.translate = `${distance * (1 - out(progress))}px 0`
  }

  function paint() {
    const p = clamp(elapsed / duration)
    const away = smooth(exit / leave)
    const fade = clamp(elapsed / 165)
    const lens = smooth(clamp(elapsed / 200)) * (1 - away)
    panel.style.setProperty('--lens', String(lens))
    card.style.setProperty('--surface', String(fade * (2 - fade) * (1 - away)))
    card.style.setProperty('--content', String(1 - away))
    const scale = 1 + 0.008 * (256 / 27) * p * (1 - p) ** 3
    card.style.transform = `translateX(${10 * (1 - p) ** 4 + 16 * away}px) scale(${scale})`
    const radius = 1.1 * (1 - clamp(p * 1.6)) ** 2 * (1 - away)
    face.style.filter = radius > 0 ? `blur(${radius}px)` : ''
    slide(line, p, 4.5)
    for (const { element, delay } of rows) slide(element, (elapsed - delay) / duration, 10)
  }

  function finish() {
    cancelAnimationFrame(frame)
    delete panel.dataset.moving
    panel.style.removeProperty('--lens')
    card.style.removeProperty('--surface')
    card.style.removeProperty('--content')
    card.style.transform = ''
    face.style.filter = ''
    for (const element of [line, ...rows.map((row) => row.element)]) {
      element.style.opacity = ''
      element.style.translate = ''
    }
    rows = []
  }

  function show(open: boolean, list: HTMLElement) {
    cancelAnimationFrame(frame)
    if (still() || (!open && !elapsed)) {
      elapsed = open ? duration : 0
      exit = 0
      return finish()
    }
    if (open && !elapsed) {
      const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length
      rows = Array.from(list.children, (element, i) => ({
        element: element as HTMLElement,
        delay: 30 + Math.floor(i / columns) * 45,
      }))
    }
    panel.dataset.moving = ''
    const end = duration + (rows.at(-1)?.delay ?? 0)
    let last = performance.now()
    function tick(now: number) {
      const delta = Math.max(0, now - last)
      last = Math.max(now, last)
      if (!open) exit = Math.min(leave, exit + delta)
      else if (exit) exit = Math.max(0, exit - delta)
      else elapsed = Math.min(end, elapsed + delta)
      if (open ? !exit && elapsed === end : exit === leave) {
        elapsed = open ? duration : 0
        exit = 0
        return finish()
      }
      paint()
      frame = requestAnimationFrame(tick)
    }
    tick(last)
  }

  return { show, finish }
}
