import { useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { get, set } from './store.ts'

const EDGE = 40

export function usePaint(
  scroller: RefObject<HTMLElement | null>,
  rowAt: RefObject<(y: number) => number>,
) {
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  return (event: PointerEvent<HTMLElement>) => {
    const list = scroller.current
    const rows = event.currentTarget
    if (event.button || !list || event.metaKey || event.ctrlKey || event.shiftKey) return
    if ((event.target as Element).closest('.quick')) return
    const at = (y: number) => rowAt.current(y - rows.getBoundingClientRect().top)
    const from = at(event.clientY)
    const first = get().page.rows[from]
    if (!first) return
    const { selected: base, shown } = get()
    const on = !base.has(first.id)
    let y = event.clientY
    let last = from
    let live = false
    let due = 0

    const draw = () => {
      const to = at(y)
      if ((!live && to === from) || (live && to === last)) return
      live = true
      last = to
      list.dataset['painting'] = ''
      const next = new Set(base)
      for (const row of get().page.rows.slice(Math.min(from, to), Math.max(from, to) + 1))
        if (on) next.add(row.id)
        else next.delete(row.id)
      set({ selected: next, cursor: to })
    }
    const roll = () => {
      due = 0
      if (!live) return
      const box = list.getBoundingClientRect()
      const by = y < box.top + EDGE ? y - box.top - EDGE : Math.max(0, y - box.bottom + EDGE)
      if (!by) return
      list.scrollTop += Math.max(-18, Math.min(18, by / 3))
      draw()
      due = requestAnimationFrame(roll)
    }
    const move = (it: globalThis.PointerEvent) => {
      if (!(it.buttons & 1) || get().shown !== shown) return end()
      y = it.clientY
      draw()
      due ||= requestAnimationFrame(roll)
    }
    const swallow = (it: MouseEvent) => {
      it.stopPropagation()
      it.preventDefault()
    }
    const end = () => {
      cancelAnimationFrame(due)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', end)
      removeEventListener('pointercancel', end)
      delete list.dataset['painting']
      stop.current = null
      if (!live) return
      addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', swallow, { capture: true }))
    }
    stop.current = end
    addEventListener('pointermove', move)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', end)
  }
}
