import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { bridge } from './engine.ts'
import { useLeave } from './motion.tsx'
import { useApp } from './store.ts'

const WAIT = 2000
const MAC = bridge.platform === 'darwin'

type Shown = { text: string; keys: string; box: DOMRect }

/** A shortcut the way this keyboard names its keys. */
export const keysOf = (keys: string) =>
  MAC ? keys : keys.replace('⌘', 'Ctrl ').replace('⇧', 'Shift ')

export function tip(label: string) {
  const [text = '', keys] = label.split(/ {2,}/)
  return { 'data-tip': text, ...(keys ? { 'data-keys': keysOf(keys) } : {}) }
}

function Bubble({ shown }: { shown: Shown }) {
  const box = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ left: number; top: number; up: boolean } | null>(null)
  useLeave(box)

  useLayoutEffect(() => {
    const it = box.current
    if (!it) return
    const { offsetWidth: width, offsetHeight: height } = it
    const { left, right, top, bottom } = shown.box
    const up = bottom + 6 + height > innerHeight - 6
    setPlace({
      left: Math.round(Math.max(8, Math.min((left + right - width) / 2, innerWidth - width - 8))),
      top: Math.round(up ? top - 6 - height : bottom + 6),
      up,
    })
  }, [shown])

  return (
    <div
      ref={box}
      className="tip"
      role="tooltip"
      data-up={place?.up || undefined}
      style={place ? { left: place.left, top: place.top } : { left: 0, top: 0, opacity: 0 }}
    >
      <span>{shown.text}</span>
      {shown.keys && <kbd>{shown.keys}</kbd>}
    </div>
  )
}

export function Tips() {
  const [shown, setShown] = useState<Shown | null>(null)

  useEffect(() => {
    let on: HTMLElement | null = null
    let timer: ReturnType<typeof setTimeout>

    const hide = () => {
      clearTimeout(timer)
      setShown(null)
    }
    const show = (it: HTMLElement) => {
      const { tip: text, keys = '' } = it.dataset
      if (!text || !it.isConnected || document.querySelector('.popover:not([data-leaving])')) return
      setShown({ text, keys, box: it.getBoundingClientRect() })
    }
    const over = (event: Event) => {
      const it = (event.target as Element).closest?.<HTMLElement>('[data-tip]') ?? null
      if (it === on) return
      hide()
      on = it
      if (!it) return
      timer = setTimeout(() => show(it), WAIT)
    }
    const focus = (event: FocusEvent) => {
      const it = event.target as HTMLElement
      if (it.matches?.('[data-tip]:focus-visible')) over(event)
    }
    const out = () => {
      hide()
      on = null
    }
    document.addEventListener('pointerover', over)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', out)
    document.documentElement.addEventListener('pointerleave', out)
    addEventListener('pointerdown', hide, true)
    addEventListener('keydown', hide, true)
    addEventListener('scroll', hide, true)
    addEventListener('blur', out)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerover', over)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', out)
      document.documentElement.removeEventListener('pointerleave', out)
      removeEventListener('pointerdown', hide, true)
      removeEventListener('keydown', hide, true)
      removeEventListener('scroll', hide, true)
      removeEventListener('blur', out)
    }
  }, [])

  return shown && <Bubble key={`${shown.text}${shown.box.left}${shown.box.top}`} shown={shown} />
}

let tellHint: (url: string) => void = () => {}
export const hint = (url: string) => tellHint(url)

export function LinkHint() {
  const route = useApp((s) => s.route)
  const [url, setUrl] = useState('')
  useEffect(() => {
    tellHint = setUrl
    const clear = (event: Event) => {
      if (!(event.target instanceof Element && event.target.closest('.prose'))) setUrl('')
    }
    const gone = () => setUrl('')
    addEventListener('mouseover', clear)
    addEventListener('keydown', gone)
    return () => {
      tellHint = () => {}
      removeEventListener('mouseover', clear)
      removeEventListener('keydown', gone)
    }
  }, [])
  useEffect(() => setUrl(''), [route])
  const found = /^(https?:\/\/)([^/?#]+)(.*)$/i.exec(url)
  if (!url) return null
  return (
    <div className="link-hint" aria-hidden>
      {found ? (
        <>
          <b>{found[2]}</b>
          {found[3] === '/' ? '' : found[3]}
        </>
      ) : (
        url.replace(/^mailto:/i, '')
      )}
    </div>
  )
}
