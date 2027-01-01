import './side.css'
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { Track } from './controls.tsx'
import { openSettings } from './desk.ts'
import { Glides } from './glides.tsx'
import { Sign, type SignName } from './signs.tsx'

export type Box = { name: string; icon: SignName; color?: string }

const TALL = 33
/** From here on only the icons stay (side.css), so the names come when the mouse rests on them. */
const slim = matchMedia('(max-width: 820px)')

/** The mailboxes on the side: the ones you chose first, then all others, then your folders. */
export function Side(props: {
  mine: Box[]
  others: Box[]
  folders: Box[]
  box: string
  count: (name: string) => number
  go: (name: string) => void
  menu: (name: string, e: MouseEvent<HTMLElement>) => void
  /** Puts one of yours in another place. */
  move: (name: string, to: number) => void
  more: (e: MouseEvent<HTMLElement>) => void
  open: boolean
  folder: (e: MouseEvent<HTMLElement>) => void
  /** There is something new to read. */
  fresh: boolean
}) {
  const { mine, others, folders } = props
  const [held, setHeld] = useState<{ name: string; y: number }>()
  const now = useRef(props)
  now.current = props
  const [icons, setIcons] = useState(slim.matches)
  useEffect(() => {
    const look = () => setIcons(slim.matches)
    slim.addEventListener('change', look)
    return () => slim.removeEventListener('change', look)
  }, [])
  const tip = (name: string) => (icons ? { 'data-tip': name, 'aria-label': name } : {})

  /** Picks one up and takes it along. The others make room for it on the way. */
  const grab = (name: string, down: PointerEvent<HTMLElement>) => {
    if (down.button || down.pointerType === 'touch') return
    const start = mine.findIndex((one) => one.name === name)
    let on = false
    const move = (e: globalThis.PointerEvent) => {
      const by = e.clientY - down.clientY
      if (!on && Math.abs(by) < 5) return
      on = true
      const y = Math.max(0, Math.min((mine.length - 1) * TALL, start * TALL + by))
      const to = Math.round(y / TALL)
      if (now.current.mine.findIndex((one) => one.name === name) !== to) now.current.move(name, to)
      setHeld({ name, y: y - to * TALL })
    }
    const end = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', end)
      removeEventListener('pointercancel', end)
      setHeld(undefined)
      if (!on) return
      const hush = (click: Event) => click.stopPropagation()
      addEventListener('click', hush, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', hush, true), 50)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', end)
    addEventListener('pointercancel', end)
  }

  const row = ({ name, icon, color }: Box, own = false) => {
    const count = props.count(name)
    const up = held?.name === name
    return (
      <button
        key={name}
        type="button"
        className="tab"
        data-name={name}
        data-held={up || undefined}
        {...tip(name)}
        aria-current={name === props.box || undefined}
        style={up ? { translate: `0 ${held.y}px` } : undefined}
        onPointerDown={own ? (e) => grab(name, e) : undefined}
        onContextMenu={(e) => props.menu(name, e)}
        onClick={() => props.go(name)}
      >
        {color === undefined ? (
          <Sign name={icon} size={16} />
        ) : (
          <i className="menu-color" data-color={color} />
        )}
        <span>{name}</span>
        {count > 0 && <small>{count}</small>}
      </button>
    )
  }
  return (
    <aside className="side" aria-label="Mailboxes">
      <Track className="side-boxes">
        <Glides of={mine.map(({ name }) => name).join()}>
          {mine.map((one) => row(one, true))}
        </Glides>
        {others.length > 0 && <hr />}
        {others.map((one) => row(one))}
        <hr />
        {folders.map((one) => row(one))}
        <button
          type="button"
          className="tab side-new"
          {...tip('New folder')}
          onClick={props.folder}
        >
          <Sign name="plus" size={16} />
          <span>New folder</span>
        </button>
      </Track>
      <div className="side-foot">
        <button type="button" className="tab" {...tip('Settings')} onClick={() => openSettings()}>
          <Sign name="settings" size={16} />
          <span>Settings</span>
        </button>
        <button
          type="button"
          className="tab only-icon"
          aria-expanded={props.open}
          aria-label="More"
          onClick={props.more}
        >
          <Sign name="dots" size={16} />
          {props.fresh && <i className="menu-fresh" />}
        </button>
      </div>
    </aside>
  )
}
