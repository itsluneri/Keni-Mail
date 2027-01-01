/** So close to the upper or lower end the list moves on by itself. */
const EDGE = 56

/**
 * Picks one mail after the other while the mouse flies over them with the button down. On the box of a mail it
 * starts at once, anywhere else as soon as the mouse gets to another mail. The first one decides: if it wasn't
 * picked, all of them get picked, otherwise all are let go. Flying back takes back what is behind.
 */
export function sweep(
  down: PointerEvent,
  o: {
    list: HTMLElement
    /** All mails that stand there, in their order. */
    ids: string[]
    picked: string[]
    show: (picked: string[], last: string) => void
  },
) {
  const { list, ids } = o
  const at = (x: number, y: number) => {
    const room = list.getBoundingClientRect()
    const inside = (n: number, from: number, to: number) => Math.max(from, Math.min(to, n))
    // Below the bar there are mails too, so everything that lies there counts.
    for (const one of document.elementsFromPoint(
      inside(x, room.left + 20, room.right - 24),
      inside(y, room.top + 2, room.bottom - 2),
    )) {
      const mail = one.closest<HTMLElement>('.mail')
      if (mail && list.contains(mail)) return ids.indexOf(mail.dataset.id!)
    }
    return -1
  }
  const box = !!(down.target as Element).closest('.mail-mark')
  const from = at(down.clientX, down.clientY)
  if (from < 0) return
  const adds = !o.picked.includes(ids[from]!)
  let mouse = { x: down.clientX, y: down.clientY }
  let to = from
  let on = false
  let frame = 0

  const look = () => {
    const now = at(mouse.x, mouse.y)
    if (now >= 0 && (now !== to || !on)) {
      to = now
      const some = new Set(ids.slice(Math.min(from, to), Math.max(from, to) + 1))
      const others = o.picked.filter((id) => !some.has(id))
      o.show(adds ? [...others, ...some] : others, ids[to]!)
    }
    on = true
  }
  const scroll = () => {
    frame = 0
    const { top, bottom } = list.getBoundingClientRect()
    const past = mouse.y < top + EDGE ? mouse.y - top - EDGE : Math.max(0, mouse.y - bottom + EDGE)
    if (!on || !past) return
    list.scrollTop += past / 5
    look()
    frame = requestAnimationFrame(scroll)
  }
  const move = (e: PointerEvent) => {
    if (!(e.buttons & 1)) return end()
    mouse = { x: e.clientX, y: e.clientY }
    if (!on) {
      const far = Math.abs(mouse.y - down.clientY) + Math.abs(mouse.x - down.clientX)
      if (far < 4 || (!box && at(mouse.x, mouse.y) === from)) return
      document.documentElement.dataset.sweeping = ''
    }
    look()
    frame ||= requestAnimationFrame(scroll)
  }
  const end = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', end)
    removeEventListener('pointercancel', end)
    cancelAnimationFrame(frame)
    delete document.documentElement.dataset.sweeping
    if (!on) return
    // Letting go is not a click.
    const hush = (click: Event) => click.stopPropagation()
    addEventListener('click', hush, { capture: true, once: true })
    setTimeout(() => removeEventListener('click', hush, true), 50)
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)
}
