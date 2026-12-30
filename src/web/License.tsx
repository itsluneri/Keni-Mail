import { useState, type FormEvent } from 'react'
import { SHOP } from '../shared/shop.ts'
import { Field } from './AddAccount.tsx'
import { bridge, engine } from './engine.ts'
import { day } from './format.ts'
import { Head } from './Panel.tsx'
import { set, useApp } from './store.ts'

export function LicensePane() {
  const license = useApp((s) => s.license)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = (job: Promise<typeof license>) => {
    setBusy(true)
    setError('')
    job
      .then((next) => {
        set({ license: next })
        setKey('')
      })
      .catch((problem: Error) => setError(problem.message))
      .finally(() => setBusy(false))
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (key.trim() && !busy) run(engine.activateLicense(key))
  }

  if (license.state === 'active')
    return (
      <>
        <Head title="License" back="about" />
        <div className="panel-part padded">
          <Field label="Key">
            <span className="license-key">{license.key}</span>
          </Field>
          <Field label="Devices">
            <span className="license-key">
              {license.used && license.limit
                ? `${license.used} of ${license.limit} used`
                : license.limit
                  ? `This one, of up to ${license.limit}`
                  : 'No limit'}
            </span>
          </Field>
          <p className="help">
            Active here since {day(license.since)}. Thank you for buying Keni Mail.
          </p>
        </div>
        <div className="panel-foot">
          <button
            type="button"
            className="text-button danger"
            disabled={busy}
            onClick={() => run(engine.removeLicense())}
          >
            Remove from this device
          </button>
          {error && <span className="help problem">{error}</span>}
        </div>
      </>
    )

  return (
    <>
      <Head title="License" back="about" />
      <form className="panel-part padded" onSubmit={submit}>
        <Field label="Key">
          <input
            autoFocus
            spellCheck={false}
            autoComplete="off"
            maxLength={220}
            value={key}
            placeholder="Paste it from your receipt"
            onChange={(event) => {
              setKey(event.target.value)
              setError('')
            }}
          />
        </Field>
        <p className={error ? 'help problem' : 'help'} role="status">
          {error ||
            (license.state === 'ended'
              ? 'The key on this device was refunded or turned off. Enter another one to go on.'
              : `Keni Mail costs ${SHOP.price}. The key arrives by email right after you buy it.`)}
        </p>
      </form>
      <div className="panel-foot">
        {SHOP.checkout && (
          <button
            type="button"
            className="text-button"
            onClick={() => bridge.openExternal(SHOP.checkout)}
          >
            Buy for {SHOP.price}
          </button>
        )}
        <button
          type="button"
          className="primary end"
          disabled={!key.trim() || busy}
          onClick={submit}
        >
          {busy ? 'Checking' : 'Activate'}
        </button>
      </div>
    </>
  )
}
