import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Ask } from '../shared/types.ts'
import { openDraft } from './compose.ts'
import { Icon } from './icons.tsx'
import { useLeave } from './motion.tsx'
import { answerAsk, hideToast, useApp } from './store.ts'

const CALM = 600

function Card({ ask, more }: { ask: Ask; more: number }) {
  const box = useRef<HTMLElement>(null)
  const [ready, setReady] = useState(false)
  useLeave(box)

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), CALM)
    return () => clearTimeout(timer)
  }, [])

  useLayoutEffect(() => {
    const root = document.documentElement.style
    root.setProperty('--under', `${(box.current?.offsetHeight ?? 0) + 12}px`)
    return () => void root.removeProperty('--under')
  }, [])

  const say = (yes: boolean) => ready && void answerAsk(ask, yes)
  return (
    <section ref={box} className="asking" role="alertdialog" aria-label={ask.title}>
      <div className="float-card">
        <p>
          <Icon name="robot" size={14} />
          {ask.app} is asking you
          {more > 0 && <small>{more} more</small>}
        </p>
        <strong>{ask.title}</strong>
        <ul>
          {ask.lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ul>
        {ask.text && <blockquote>{ask.text}</blockquote>}
      </div>
      <div className="tray-foot">
        {ask.draftId && (
          <button
            type="button"
            className="text-button"
            disabled={!ready}
            onClick={() => {
              if (!ready) return
              hideToast()
              void answerAsk(ask, false).then(() => openDraft(ask.draftId))
            }}
          >
            Open draft
          </button>
        )}
        <span />
        <button type="button" className="text-button" disabled={!ready} onClick={() => say(false)}>
          No
        </button>
        <button type="button" className="primary" disabled={!ready} onClick={() => say(true)}>
          {ask.yes}
        </button>
      </div>
    </section>
  )
}

export function Asking() {
  const asks = useApp((s) => s.asks)
  const [ask] = asks
  return ask ? <Card key={ask.id} ask={ask} more={asks.length - 1} /> : null
}
