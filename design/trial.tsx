import './trial.css'
import { useEffect, useState } from 'react'
import { SHOP, timeLeft } from '../src/shared/shop.ts'
import { openSettings } from './desk.ts'
import { gate } from './gate.tsx'
import { source } from './source.ts'

/** The day and the time it is over: “Monday, 4 January at 14:20”. */
export function endSaid(ends: number) {
  const day = new Date(ends).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const time = new Date(ends).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return `${day} at ${time}`
}

const two = (count: number) => String(count).padStart(2, '0')

/** Runs down to the second it is over: “2d 23:41:07”. */
export function Countdown({ ends }: { ends: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    // Right when the next second begins, so none is ever skipped or shown twice.
    const wait = setTimeout(() => setNow(Date.now()), ((ends - Date.now()) % 1000) + 5 || 1000)
    return () => clearTimeout(wait)
  }, [now, ends])
  const left = Math.max(0, Math.ceil((ends - now) / 1000))
  const days = Math.floor(left / 86_400)
  const [hours, minutes, seconds] = [(left % 86_400) / 3600, (left % 3600) / 60, left % 60]
  return (
    <span className="countdown" role="timer" aria-label={timeLeft(ends, now)}>
      {days > 0 && `${days}d `}
      {[hours, minutes, seconds].map((one) => two(Math.floor(one))).join(':')}
    </span>
  )
}

/** While somebody tries the app: how long that still goes, and the way to keep it. */
export function Trial() {
  const { trial } = gate.use()
  if (!trial) return null
  return (
    <div className="trial" data-soon={trial - Date.now() < 86_400_000 || undefined}>
      <button
        type="button"
        className="tab"
        data-tip={`Your trial ends on ${endSaid(trial)}`}
        onClick={() => openSettings('general', 'license')}
      >
        <Countdown ends={trial} />
      </button>
      <button type="button" className="trial-buy" onClick={() => source.open(SHOP.checkout)}>
        Buy now
      </button>
    </div>
  )
}
