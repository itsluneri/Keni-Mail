import { useEffect, useRef, useState } from 'react'

type Tip = { text: string; key: string; left: number; top: number }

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
          const { tip: text = '', key = '' } = what.dataset
          setTip({ text, key, left: box.left + box.width / 2, top: box.bottom + 7 })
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
  const half = tip ? (box.current?.offsetWidth ?? 90) / 2 + 8 : 0
  return (
    <div
      ref={box}
      className="tip"
      aria-hidden
      data-on={on || undefined}
      style={tip && { left: Math.min(tip.left, innerWidth - half), top: tip.top }}
    >
      {tip?.text}
      {tip?.key && <small>{tip.key}</small>}
    </div>
  )
}
