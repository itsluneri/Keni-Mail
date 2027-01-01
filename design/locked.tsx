import { useEffect, useState, type FormEvent } from 'react'
import { SHOP } from '../src/shared/shop.ts'
import { gate } from './gate.tsx'
import { source } from './source.ts'
import { AppIcon, Ground } from './welcome.tsx'

const SAYS = {
  none: [
    'Try Keni for free.',
    `Everything works for ${SHOP.trial} days. You don’t need a card or an account with us.`,
  ],
  over: [
    `Your ${SHOP.trial} days are over.`,
    `We hope you liked it. Keni is ${SHOP.price}, once. Your mail and settings are still here.`,
  ],
  ended: [
    'Your license has ended.',
    'The key on this computer was refunded or turned off. Your mail is still here.',
  ],
} as const

/** Without a license or a trial there is nothing behind this. */
export function Locked({ why }: { why: 'none' | 'over' | 'ended' }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  const use = (key: string) => {
    if (!key || busy) return
    setBusy(true)
    setWrong('')
    source
      .license?.(key.trim())
      .catch((error: Error) => setWrong(error.message))
      .finally(() => setBusy(false))
  }
  const tries = () => {
    if (busy) return
    setBusy(true)
    setWrong('')
    source
      .trial?.()
      .catch((error: Error) => setWrong(error.message))
      .finally(() => setBusy(false))
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    use(key.trim())
  }
  // Whoever comes from the website right after buying doesn't have to type anything.
  const { key: brought } = gate.use()
  useEffect(() => {
    if (!brought) return
    gate.save({ key: '' })
    setKey(brought)
    use(brought)
  }, [brought])
  return (
    <div className="welcome locked" data-at="quiet" role="dialog" aria-modal aria-label="License">
      <Ground at="quiet" />
      <div className="page-in">
        <div className="hello">
          <AppIcon />
          <h1>{SAYS[why][0]}</h1>
          <p>{SAYS[why][1]}</p>
          {why === 'none' ? (
            <button
              type="button"
              className="go locked-go"
              autoFocus
              disabled={busy}
              onClick={tries}
            >
              Start {SHOP.trial} free days
            </button>
          ) : (
            <button
              type="button"
              className="go locked-go"
              onClick={() => source.open(SHOP.checkout)}
            >
              Buy now for {SHOP.price}
            </button>
          )}
          <p className="locked-or">Have a key already?</p>
          <form className="locked-form" onSubmit={submit}>
            <input
              className="input"
              spellCheck={false}
              autoComplete="off"
              aria-label="License key"
              maxLength={220}
              placeholder="KENI-…"
              value={key}
              onChange={(e) => {
                setKey(e.target.value)
                setWrong('')
              }}
            />
            <button type="submit" className="pill" disabled={!key.trim() || busy}>
              {busy && key ? 'Checking' : 'Use it'}
            </button>
          </form>
          <p className="help" data-bad role="status">
            {wrong}
          </p>
          {why === 'none' && (
            <button type="button" className="back" onClick={() => source.open(SHOP.checkout)}>
              Buy a key for {SHOP.price}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
