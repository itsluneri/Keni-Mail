import './bar.css'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'

type Said = { name: string; children: ReactNode }

/** What it says has a name. Another name is something else, and the bar changes into it.
    Without one it folds up, still showing the last thing it said. */
export function Bar(props: {
  name: string | undefined
  /** It goes by itself after a while, unless the mouse is on it. Starts again with every `again`. */
  gone?: (() => void) | undefined
  again?: unknown
  children?: ReactNode
}) {
  const { name, gone, again, children } = props
  const [now, setNow] = useState<Said>()
  const [old, setOld] = useState<Said>()
  const [held, setHeld] = useState(false)
  const [wide, setWide] = useState(42)
  /** As wide as what it says, also while it folds up. */
  const [full, setFull] = useState(42)
  const said = useRef<HTMLDivElement>(null)

  if (name !== undefined && (now?.name !== name || now.children !== children)) {
    if (now && now.name !== name) setOld(now)
    setNow({ name, children })
  }

  useLayoutEffect(() => {
    if (!said.current) return
    if (name === undefined) return setWide(42)
    setWide(said.current.offsetWidth)
    setFull(said.current.offsetWidth)
  }, [now, name])

  useEffect(() => {
    if (!old) return
    const done = setTimeout(() => setOld(undefined), 100)
    return () => clearTimeout(done)
  }, [old])
  useEffect(() => {
    if (name !== undefined) return
    setHeld(false)
    const done = setTimeout(() => setNow(undefined), 230)
    return () => clearTimeout(done)
  }, [name])
  useEffect(() => {
    if (!gone || held) return
    const done = setTimeout(gone, 6000)
    return () => clearTimeout(done)
  }, [!gone, held, again])

  if (!now) return null
  return (
    <div
      className="bar"
      role="status"
      data-gone={name === undefined || undefined}
      style={{ '--bar': `${wide}px`, '--full': `${full}px` } as CSSProperties}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      <div className="bar-shade" />
      <div className="bar-edge cut">
        <div className="bar-face cut">
          {old && old.name !== now.name && (
            <div key={old.name} className="bar-in" data-old inert>
              {old.children}
            </div>
          )}
          <div key={now.name} ref={said} className="bar-in">
            {now.children}
          </div>
        </div>
      </div>
    </div>
  )
}

/** A number. When it changes, the old one leaves to one side and the new one comes from the other. */
export function Roll({ n }: { n: number }) {
  const [now, setNow] = useState(n)
  const [was, setWas] = useState<number>()
  if (n !== now) {
    setWas(now)
    setNow(n)
  }
  return (
    <span className="roll" data-down={(was !== undefined && was > now) || undefined}>
      <span key={now} className={was === undefined ? undefined : 'roll-in'}>
        {now}
      </span>
      {was !== undefined && (
        <span
          key={`${was} ${now}`}
          className="roll-out"
          aria-hidden
          onAnimationEnd={() => setWas(undefined)}
        >
          {was}
        </span>
      )}
    </span>
  )
}
