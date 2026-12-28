import { useState, type KeyboardEvent } from 'react'
import { Icon, type IconName } from './icons.tsx'
import { Trail } from './motion.tsx'

export type Find = {
  key: string
  label: string
  icon: IconName
  hint?: string | undefined
  color?: string | undefined
  current?: boolean
  run(): void
}

/** A search field with a list under it, all reachable with the arrow keys. */
export function Finder({
  icon,
  label,
  placeholder,
  find,
  none,
  onClose,
}: {
  icon: IconName
  label: string
  placeholder: string
  find(query: string): Find[]
  none?: string
  onClose(): void
}) {
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const list = find(text.trim())
  const chosen = Math.min(at, list.length - 1)
  const pick = (one: Find | undefined) => {
    if (!one) return
    onClose()
    one.run()
  }
  const keys = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (by) {
      event.preventDefault()
      setAt((chosen + by + list.length) % Math.max(list.length, 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      pick(list[chosen])
    }
  }
  return (
    <div className="mover">
      <label className="mover-find">
        <Icon name={icon} size={16} />
        <input
          autoFocus
          spellCheck={false}
          maxLength={200}
          aria-label={label}
          placeholder={placeholder}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setAt(0)
          }}
          onKeyDown={keys}
        />
      </label>
      {list.length > 0 ? (
        <div className="menu" role="listbox">
          <Trail />
          {list.map((one, index) => (
            <button
              key={one.key}
              type="button"
              role="option"
              tabIndex={-1}
              className="menu-item"
              aria-selected={index === chosen}
              data-current={index === chosen || undefined}
              ref={index === chosen ? (it) => it?.scrollIntoView({ block: 'nearest' }) : null}
              data-color={one.color || undefined}
              onPointerMove={() => setAt(index)}
              onClick={() => pick(one)}
            >
              <Icon name={one.icon} size={16} />
              <span>{one.label}</span>
              {one.current ? <Icon name="check" size={14} /> : one.hint && <kbd>{one.hint}</kbd>}
            </button>
          ))}
        </div>
      ) : (
        none && <p className="mover-none">{none}</p>
      )}
    </div>
  )
}
