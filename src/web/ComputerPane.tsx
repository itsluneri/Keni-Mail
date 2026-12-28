import { useEffect, useState } from 'react'
import type { Running } from '../shared/running.ts'
import { bridge } from './engine.ts'
import { Line } from './Panel.tsx'
import { fail } from './store.ts'
import { Switch } from './ui.tsx'

const WINDOWS = bridge.platform === 'win32'

export function ComputerLines() {
  const [now, setNow] = useState<Running>()
  useEffect(() => {
    const look = () => void bridge.running().then(setNow, fail)
    look()
    // Windows asks which mail app to use in its own settings, so the answer can change there.
    addEventListener('focus', look)
    return () => removeEventListener('focus', look)
  }, [])
  const change = (patch: Partial<Running>) => {
    if (now) setNow({ ...now, ...(patch.mail ? {} : patch) })
    bridge.setRunning(patch).then(setNow, fail)
  }
  return (
    <>
      {typeof now?.stay === 'boolean' && (
        <Line label="Keep running" note="Also with the window closed">
          <Switch label="Keep running" on={now.stay} onChange={(stay) => change({ stay })} />
        </Line>
      )}
      {typeof now?.start === 'boolean' && (
        <Line label="Start with the computer" note="Without opening a window">
          <Switch
            label="Start with the computer"
            on={now.start}
            onChange={(start) => change({ start })}
          />
        </Line>
      )}
      {typeof now?.mail === 'boolean' && (
        <Line
          label="Open email links"
          note={
            now.mail
              ? 'Keni Mail is your mail app'
              : WINDOWS
                ? 'Pick Keni Mail there'
                : 'Another app does that now'
          }
        >
          {!now.mail && (
            <button type="button" className="soft-button" onClick={() => change({ mail: true })}>
              {WINDOWS ? 'Windows settings' : 'Use Keni Mail'}
            </button>
          )}
        </Line>
      )}
    </>
  )
}
