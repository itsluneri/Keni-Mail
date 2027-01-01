import { useLayoutEffect, useRef, useState } from 'react'
import { enter } from './find-motion.ts'
import { Sign } from './signs.tsx'

const title = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' })
const NAMES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

/** A month to pick a day from, and the time on it. Stands in a menu. */
export function Days({ pick }: { pick: (at: number) => void }) {
  const today = new Date(new Date().setHours(0, 0, 0, 0))
  const [day, setDay] = useState(() => new Date(today.getTime() + 36 * 3_600_000))
  const [month, setMonth] = useState(() => new Date(day.getFullYear(), day.getMonth(), 1))
  const [clock, setClock] = useState('08:00')
  const [hour = 0, minute = 0] = clock.split(':').map(Number)
  const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime()
  const grid = useRef<HTMLDivElement>(null)
  const way = useRef<'on' | 'back'>(undefined)
  useLayoutEffect(() => {
    if (way.current) enter(grid.current!, way.current)
  }, [month])
  const turn = (by: 1 | -1) => {
    way.current = by > 0 ? 'on' : 'back'
    setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1))
  }
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  return (
    <form
      className="days"
      onSubmit={(e) => {
        e.preventDefault()
        if (at > Date.now()) pick(at)
      }}
    >
      <header>
        <b>{title.format(month)}</b>
        <button
          type="button"
          aria-label="Month before"
          disabled={month <= today}
          onClick={() => turn(-1)}
        >
          <Sign name="left" size={16} />
        </button>
        <button type="button" aria-label="Next month" onClick={() => turn(1)}>
          <Sign name="right" size={16} />
        </button>
      </header>
      <div ref={grid} className="days-grid">
        {NAMES.map((name) => (
          <small key={name}>{name}</small>
        ))}
        {Array.from({ length: count }, (_, n) => {
          const one = new Date(month.getFullYear(), month.getMonth(), n + 1)
          return (
            <button
              key={n}
              type="button"
              style={n ? undefined : { gridColumnStart: ((one.getDay() + 6) % 7) + 1 }}
              disabled={one < today}
              data-today={one.getTime() === today.getTime() || undefined}
              aria-pressed={one.toDateString() === day.toDateString()}
              onClick={() => setDay(one)}
            >
              {n + 1}
            </button>
          )
        })}
      </div>
      <footer>
        <input
          type="time"
          required
          aria-label="Time"
          value={clock}
          onChange={(e) => setClock(e.target.value)}
          onKeyDown={(e) => e.key !== 'Escape' && e.stopPropagation()}
        />
        <button type="submit" disabled={!(at > Date.now())}>
          Set
        </button>
      </footer>
    </form>
  )
}
