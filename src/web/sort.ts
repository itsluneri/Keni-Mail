import { useEffect, useRef, type PointerEvent as Press } from 'react'
import { GLIDE, still } from './motion.tsx'

type Part = { node: HTMLElement; key: string; at: number; size: number }

export function useSort(
  axis: 'x' | 'y',
  onDrop: (key: string, before: string | null, after: string | null) => void,
) {
  const drop = useRef(onDrop)
  drop.current = onDrop
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  return (event: Press<HTMLElement>) => {
    if (event.button !== 0 || event.ctrlKey || stop.current) return
    const box = event.currentTarget
    const target = event.target as HTMLElement
    const node = target.closest<HTMLElement>('[data-key]')
    if (!node || node.dataset['fixed'] !== undefined || target.closest('[data-no-sort]')) return
    const start = axis === 'x' ? event.clientX : event.clientY
    const id = event.pointerId
    let parts: Part[] = []
    let from = -1
    let to = -1
    let gap = 0

    const shift = (part: Part, by: number) => {
      part.node.style.translate = by ? (axis === 'x' ? `${by}px 0` : `0 ${by}px`) : ''
    }
    const begin = () => {
      parts = [...box.querySelectorAll<HTMLElement>('[data-key]')].map((one) => ({
        node: one,
        key: one.dataset['key'] ?? '',
        at: axis === 'x' ? one.offsetLeft : one.offsetTop,
        size: axis === 'x' ? one.offsetWidth : one.offsetHeight,
      }))
      from = parts.findIndex((one) => one.node === node)
      to = from
      const [first, second] = parts
      gap = first && second ? second.at - first.at - first.size : 0
      box.dataset['sorting'] = ''
      node.dataset['held'] = ''
      box.setPointerCapture(id)
    }
    const move = (next: PointerEvent) => {
      if (next.pointerId !== id) return
      const by = (axis === 'x' ? next.clientX : next.clientY) - start
      if (from < 0) {
        if (Math.abs(by) < 5) return
        begin()
      }
      const held = parts[from]
      const first = parts[0]
      const last = parts.at(-1)
      if (!held || !first || !last) return
      const low = first.at - held.at
      const high = last.at + last.size - held.at - held.size
      const way = Math.max(low, Math.min(high, by))
      shift(held, way)
      const beginAt = held.at + way
      const end = beginAt + held.size
      to = from
      parts.forEach((one, index) => {
        if (index === from) return
        const middle = one.at + one.size / 2
        const passed = index > from ? end > middle : index < from ? beginAt < middle : false
        shift(one, passed ? (index > from ? -1 : 1) * (held.size + gap) : 0)
        if (passed) to = index > from ? Math.max(to, index) : Math.min(to, index)
      })
    }
    const clear = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
      removeEventListener('keydown', key, true)
      stop.current = null
    }
    const settle = (commit: boolean) => {
      clear()
      const held = parts[from]
      if (!held) return
      addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', swallow, true), 50)
      const others = commit ? parts.filter((_, index) => index !== from) : []
      const before = commit ? (others[to]?.key ?? null) : null
      const after = commit ? (others[to - 1]?.key ?? null) : null
      const spot = parts[to]
      const away =
        commit && spot ? (to > from ? spot.at + spot.size - held.size : spot.at) : held.at
      if (!commit) parts.forEach((one) => one !== held && shift(one, 0))
      const finish = () => {
        box.dataset['settling'] = ''
        parts.forEach((one) => shift(one, 0))
        delete node.dataset['held']
        if (commit && to !== from) drop.current(held.key, before, after)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            delete box.dataset['sorting']
            delete box.dataset['settling']
          }),
        )
      }
      if (still()) return finish()
      const goal = away - held.at
      const glide = held.node.animate(
        [{ translate: axis === 'x' ? `${goal}px 0` : `0 ${goal}px` }],
        { duration: 160, easing: GLIDE },
      )
      glide.onfinish = finish
      glide.oncancel = finish
    }
    const up = (next: PointerEvent) => {
      if (next.pointerId === id) settle(true)
    }
    const cancel = () => settle(false)
    const key = (next: KeyboardEvent) => {
      if (next.key !== 'Escape' || from < 0) return
      next.preventDefault()
      next.stopPropagation()
      cancel()
    }
    const swallow = (next: Event) => {
      next.stopPropagation()
      next.preventDefault()
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    addEventListener('keydown', key, true)
    stop.current = clear
  }
}
