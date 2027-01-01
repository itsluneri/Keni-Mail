import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { hintOf, type Deed } from './keymap.ts'

type Tip = { text: string; key: string; left: number; top: number; up: boolean; beside: boolean }

/** A small label below whatever has a `data-tip`, once the mouse rests on it. */
export function Tip() {
  const [tip, setTip] = useState<Tip>()
  const [on, setOn] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    let now: Element | null = null
    let since = 0
    const hide = () => {
      clearTimeout(timer.current)
      now = null
      setOn((was) => {
        if (was) since = Date.now()
        return false
      })
    }
    const over = (e: PointerEvent) => {
      const what = (e.target as Element).closest<HTMLElement>('[data-tip]')
      if (what === now) return
      hide()
      if (!what || e.pointerType === 'touch') return
      now = what
      // Going from one to the next, the second one doesn't wait again.
      timer.current = setTimeout(
        () => {
          if (!what.isConnected) return
          const box = what.getBoundingClientRect()
          // A key somebody can change is looked up only now, so it is always the right one.
          const { tip: text = '', deed } = what.dataset
          const key = deed ? hintOf(deed as Deed) : (what.dataset.key ?? '')
          // Next to the lower edge of the window, and where one writes, it stands above.
          const below = box.bottom + 7
          const up = below + 32 > innerHeight || !!what.closest('.write-base')
          const top = up ? box.top - 33 : below
          // On the side there is only room next to it.
          const beside = !!what.closest('.side')
          setTip({
            text,
            key,
            left: beside ? box.right + 8 : box.left + box.width / 2,
            top: beside ? box.top + box.height / 2 - 13 : top,
            up,
            beside,
          })
          setOn(true)
        },
        Date.now() - since < 300 ? 60 : 500,
      )
    }
    addEventListener('pointerover', over)
    addEventListener('pointerdown', hide, true)
    addEventListener('keydown', hide, true)
    addEventListener('scroll', hide, true)
    addEventListener('blur', hide)
    return () => {
      clearTimeout(timer.current)
      removeEventListener('pointerover', over)
      removeEventListener('pointerdown', hide, true)
      removeEventListener('keydown', hide, true)
      removeEventListener('scroll', hide, true)
      removeEventListener('blur', hide)
    }
  }, [])

  // It stays inside the window, also next to the edge.
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!tip || tip.beside) return
    const half = box.current!.offsetWidth / 2 + 8
    box.current!.style.left = `${Math.max(half, Math.min(tip.left, innerWidth - half))}px`
  }, [tip])
  return (
    <div
      ref={box}
      className="tip"
      aria-hidden
      data-on={on || undefined}
      data-up={tip?.up || undefined}
      data-beside={tip?.beside || undefined}
      style={tip && { left: tip.left, top: tip.top }}
    >
      {tip?.text}
      {tip?.key && <small>{tip.key}</small>}
    </div>
  )
}
