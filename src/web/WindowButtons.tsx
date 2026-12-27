import { bridge } from './engine.ts'
import { useApp } from './store.ts'

const LINES = {
  min: <path d="M1 5h8" />,
  max: <rect x="1" y="1" width="8" height="8" rx="1.75" />,
  back: (
    <>
      <rect x="1" y="3" width="6" height="6" rx="1.5" />
      <path d="M3.5 1h3.75C8.2 1 9 1.8 9 2.75V6.5" />
    </>
  ),
  close: <path d="m1.4 1.4 7.2 7.2m0-7.2L1.4 8.6" />,
}

export function WindowButtons() {
  const maximized = useApp((s) => s.maximized)
  const fullscreen = useApp((s) => s.fullscreen)
  if (bridge.platform === 'darwin' || fullscreen) return null
  const all = [
    ['min', 'Minimize', 'min'],
    ['max', maximized ? 'Restore' : 'Maximize', maximized ? 'back' : 'max'],
    ['close', 'Close', 'close'],
  ] as const
  return (
    <div className="window-buttons">
      {all.map(([what, label, look]) => (
        <button
          key={what}
          type="button"
          className="icon-button"
          tabIndex={-1}
          aria-label={label}
          data-window={what}
          onClick={() => bridge.windowDo(what)}
        >
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden>
            {LINES[look]}
          </svg>
        </button>
      ))}
    </div>
  )
}
