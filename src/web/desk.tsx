import '@fontsource-variable/inter/opsz.css'
import './styles/app.css'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { DeskCard } from '../main/desk.ts'
import type { Bridge } from '../main/preload.ts'
import icon from './icon.png'
import { Icon } from './icons.tsx'

const STAY = 8000
const bridge = (window as unknown as { monomail: Bridge }).monomail
document.documentElement.dataset['os'] = bridge.platform

type Shown = DeskCard & { key: number; leaving?: boolean }

function Card({ card, onGone }: { card: Shown; onGone(): void }) {
  const [held, setHeld] = useState(false)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => {
    if (held || leaving) return
    const timer = setTimeout(() => setLeaving(true), STAY)
    return () => clearTimeout(timer)
  }, [held, leaving])
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onGone, 170)
    return () => clearTimeout(timer)
  }, [leaving])
  return (
    <div
      className="news"
      data-leaving={leaving || undefined}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      <button
        type="button"
        className="news-open"
        onClick={() => {
          setLeaving(true)
          bridge.deskOpen(card)
        }}
      >
        <img src={icon} alt="" width={36} height={36} draggable={false} />
        <span className="news-text">
          <strong>{card.title}</strong>
          <b>{card.body}</b>
          {card.snippet && <small>{card.snippet}</small>}
        </span>
      </button>
      <span className="news-tools">
        <button
          type="button"
          className="icon-button"
          aria-label="Close"
          onClick={() => setLeaving(true)}
        >
          <Icon name="x" size={14} />
        </button>
      </span>
    </div>
  )
}

function Desk() {
  const [cards, setCards] = useState<Shown[]>([])
  const box = useRef<HTMLDivElement>(null)
  const next = useRef(0)
  useEffect(() => {
    const off = bridge.onDeskCard((card) =>
      setCards((old) => [...old, { ...card, key: ++next.current }].slice(-3)),
    )
    bridge.deskReady()
    return off
  }, [])
  useLayoutEffect(() => {
    bridge.deskSize(cards.length ? (box.current?.offsetHeight ?? 0) : 0)
  }, [cards])
  return (
    <div ref={box} className="desk">
      {cards.map((card) => (
        <Card
          key={card.key}
          card={card}
          onGone={() => setCards((old) => old.filter((one) => one.key !== card.key))}
        />
      ))}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Desk />)
