import { useState, type FormEvent } from 'react'
import { SHOP } from '../shared/shop.ts'
import { bridge, engine } from './engine.ts'
import icon from './icon.png'
import { useApp } from './store.ts'

export function Locked() {
  const ended = useApp((s) => s.license.state === 'ended')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!key.trim() || busy) return
    setBusy(true)
    setError('')
    engine
      .activateLicense(key)
      .catch((problem: Error) => setError(problem.message))
      .finally(() => setBusy(false))
  }
  return (
    <main className="welcome">
      <section className="hello">
        <img src={icon} alt="" width={104} height={104} draggable={false} />
        <h1>{ended ? 'Your license has ended' : 'Enter your license key'}</h1>
        <p>
          {ended
            ? 'The key on this device was refunded or turned off. Your mail is still here.'
            : 'You find it in the email you got after buying Keni Mail.'}
        </p>
        <form className="unlock" onSubmit={submit}>
          <input
            autoFocus
            spellCheck={false}
            autoComplete="off"
            aria-label="License key"
            maxLength={220}
            value={key}
            placeholder="KENI-…"
            onChange={(event) => {
              setKey(event.target.value)
              setError('')
            }}
          />
          <button type="submit" className="primary" disabled={!key.trim() || busy}>
            {busy ? 'Checking' : 'Activate'}
          </button>
        </form>
        <span className="problem unlock-note" role="status">
          {error}
        </span>
        {SHOP.checkout && (
          <button
            type="button"
            className="text-button"
            onClick={() => bridge.openExternal(SHOP.checkout)}
          >
            Buy a key for {SHOP.price}
          </button>
        )}
      </section>
    </main>
  )
}
