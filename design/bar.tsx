import './bar.css'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { FADE, MOVE, still } from './motion.ts'
import { useRoom } from './room.ts'

/** Until the last button has come to rest after the bar sprang up. */
const RISE = 560
/** Until a message has come to rest. */
const SWING = 340

type Said = { name: string; children: ReactNode }

/** What it says has a name. Another name is something else, and the bar changes into it.
    Without one it goes, still showing the last thing it said. */
export function Bar(props: {
  name: string | undefined
  /** How much at the left isn't its page, if that isn't what it is for everything else. */
  left?: number | undefined
  /** It goes by itself after a while, unless the mouse is on it. Starts again with every `again`. */
  gone?: (() => void) | undefined
  again?: unknown
  /** How long that is, in milliseconds. */
  stay?: number | undefined
  /** Another one stands below it, or whatever is being written. */
  high?: boolean
  /** It springs up from below the edge in its full width, and goes back down there. */
  dock?: boolean
  children?: ReactNode
}) {
  const { name, gone, again, stay = 6000, high = false, dock = false, children } = props
  const [now, setNow] = useState<Said>()
  const [old, setOld] = useState<Said>()
  const [held, setHeld] = useState(false)
  const [wide, setWide] = useState(42)
  const [rising, setRising] = useState(false)
  const [fresh, setFresh] = useState(false)
  const said = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const was = useRef(high)
  useRoom(box, !!now)
  useLayoutEffect(() => {
    if (was.current === high) return
    was.current = high
    if (!still()) box.current?.animate({ translate: [`0 ${high ? 50 : -50}px`, '0 0'] }, MOVE)
  }, [high])

  if (name !== undefined && (now?.name !== name || now.children !== children)) {
    if (now && now.name !== name) setOld(now)
    setNow({ name, children })
  }

  useLayoutEffect(() => {
    if (said.current && name !== undefined) setWide(said.current.offsetWidth)
  }, [now, name])
  useLayoutEffect(() => {
    if (!dock || !now) return
    setRising(true)
    const done = setTimeout(() => setRising(false), RISE)
    return () => {
      clearTimeout(done)
      setRising(false)
    }
  }, [dock, !now])

  // It has its full width from the first moment. Only what comes after that changes it in front of one's eyes.
  useLayoutEffect(() => {
    if (dock || !now) return
    setFresh(true)
    const done = setTimeout(() => setFresh(false), SWING)
    return () => clearTimeout(done)
  }, [dock, !now])

  useEffect(() => {
    if (!old) return
    const done = setTimeout(() => setOld(undefined), FADE.duration)
    return () => clearTimeout(done)
  }, [old])
  useEffect(() => {
    if (name !== undefined) return
    setHeld(false)
    const done = setTimeout(() => setNow(undefined), MOVE.duration)
    return () => clearTimeout(done)
  }, [name])
  useEffect(() => {
    if (!gone || held) return
    const done = setTimeout(gone, stay)
    return () => clearTimeout(done)
  }, [!gone, held, again])

  if (!now) return null
  return (
    <div
      ref={box}
      className="bar"
      data-high={high || undefined}
      data-dock={dock || undefined}
      data-rising={rising || undefined}
      data-fresh={(fresh && name !== undefined) || undefined}
      role="status"
      data-gone={name === undefined || undefined}
      style={
        {
          '--bar': `${wide}px`,
          ...(props.left !== undefined && { '--left': `${props.left}px` }),
        } as CSSProperties
      }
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

/** While a dialog is open the page behind it is blurred, and a message in there couldn't be read. So it stands on top. */
export const Over = ({ there, children }: { there: boolean; children: ReactNode }) =>
  there ? createPortal(<div className="bar-over">{children}</div>, document.body) : children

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
