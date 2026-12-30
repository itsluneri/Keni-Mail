import { useEffect, useRef, useState, type FormEvent } from 'react'
import { isLocal, KEY_PAGE, RIGHTS } from '../shared/cloudflare.ts'
import { Field } from './AddAccount.tsx'
import { bridge, engine } from './engine.ts'
import { Grow } from './motion.tsx'
import { goAccount, toast, useApp } from './store.ts'
import { Pick, Switch } from './ui.tsx'

/** Makes an address at Cloudflare. Its mail lands in an account that is there already. */
export function CloudflareAddress({ address: start, name }: { address: string; name: string }) {
  const [before = '', domain = ''] = start.split('@')
  const accounts = useApp((s) => s.accounts).filter((one) => one.provider !== 'resend')
  const now = useApp((s) => s.accountId)
  const [step, setStep] = useState<'look' | 'connect' | 'key' | 'name' | 'confirm'>('look')
  const [key, setKey] = useState('')
  const [local, setLocal] = useState(before)
  /** Whether there is a normal sign-in, so nobody has to make a key. */
  const [connect, setConnect] = useState(false)
  const [to, setTo] = useState(
    () => accounts.find((one) => one.id === now)?.id ?? accounts[0]?.id ?? 0,
  )
  const [send, setSend] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const address = `${local.trim().toLowerCase()}@${domain}`
  const goal = accounts.find((one) => one.id === to)
  const waits = !!goal?.waiting.includes(address)
  const there = !!goal?.aliases.some((one) => one.address === address)

  useEffect(() => {
    engine.cloudflare(domain).then(
      ({ known, connect: can }) => {
        setConnect(can)
        setStep(known ? 'name' : can ? 'connect' : 'key')
      },
      () => setStep('key'),
    )
  }, [domain])
  useEffect(() => field.current?.focus(), [step])
  // The click in the mail can come any time, also while this page is open.
  useEffect(() => {
    if (step === 'confirm' && there && !waits) goAccount(to, address)
  }, [step, there, waits])

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await job()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (step === 'confirm') return goAccount(to)
    if (step === 'connect')
      return void run(async () => {
        await engine.cloudflareConnect(domain)
        setStep('name')
      })
    if (step === 'key')
      return void run(async () => {
        await engine.cloudflareKey(domain, key)
        setKey('')
        setStep('name')
      })
    if (step !== 'name' || !goal) return
    if (!isLocal(local.trim())) return setError('Use letters, numbers, dots and dashes.')
    void run(async () => {
      const { state, note } = await engine.makeAddress({ address, name, accountId: to, send })
      if (state === 'confirm') return setStep('confirm')
      goAccount(to, address)
      toast(note ? `${address} is ready. ${note}` : `${address} is ready`, undefined, 8000)
    })
  }

  const ready =
    step === 'confirm' ||
    step === 'connect' ||
    (step === 'key' ? !!key.trim() : step === 'name' && !!local)
  return (
    <form className="column form steady" noValidate onSubmit={submit}>
      <h1>New address at Cloudflare</h1>
      <p className="intro">Its mail lands in an account you already have.</p>
      <div className="tray">
        <div className="paper fields">
          <Grow>
            {step === 'connect' && (
              <div className="appear">
                <p className="help">
                  Connect the Cloudflare account that has {domain}. Your browser opens, you say yes
                  there, and Keni Mail does the rest. It only uses this to set up mail.
                </p>
                <p className="help">
                  Rather not?{' '}
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setError('')
                      setStep('key')
                    }}
                  >
                    Use a key instead
                  </button>
                </p>
              </div>
            )}
            {step === 'key' && (
              <div className="appear">
                <Field label="Key">
                  <input
                    ref={field}
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={400}
                    value={key}
                    placeholder="Paste it here"
                    onChange={(event) => {
                      setKey(event.target.value)
                      setError('')
                    }}
                  />
                </Field>
                <p className="help">
                  Keni Mail needs a key from Cloudflare to make the address.{' '}
                  <button
                    type="button"
                    className="link"
                    onClick={() => bridge.openExternal(KEY_PAGE)}
                  >
                    Make a key
                  </button>{' '}
                  and check that it has these permissions
                  {connect && (
                    <>
                      {', or '}
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          setError('')
                          setStep('connect')
                        }}
                      >
                        connect without one
                      </button>
                    </>
                  )}
                  :
                </p>
                <ul className="rights">
                  {Object.entries(RIGHTS).map(([right, name]) => (
                    <li key={right}>
                      {name}
                      {right === 'sending' && <small>only to send from it</small>}
                      {right === 'plan' && <small>only to warn you when it ends</small>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {step === 'name' && (
              <div className="appear">
                <Field label="Address">
                  <input
                    ref={field}
                    className="local"
                    spellCheck={false}
                    autoCapitalize="off"
                    maxLength={64}
                    value={local}
                    placeholder="hello"
                    onChange={(event) => {
                      setLocal(event.target.value.replace(/@.*$/, ''))
                      setError('')
                    }}
                  />
                  <small className="after">@{domain}</small>
                </Field>
                <div className="field wide">
                  <span>Lands in</span>
                  <Pick<number>
                    label="Lands in"
                    value={to}
                    options={accounts.map((one) => ({ value: one.id, label: one.email }))}
                    onChange={setTo}
                  />
                </div>
                <div className="setting">
                  <span>
                    Send from it too
                    <em>Needs Cloudflare’s paid plan, from $5 a month</em>
                  </span>
                  <Switch label="Send from it too" on={send} onChange={setSend} />
                </div>
              </div>
            )}
            {step === 'confirm' && (
              <div className="appear">
                <p className="help">
                  Cloudflare just sent a mail to {goal?.email}. Click the link in it, and {address}{' '}
                  starts by itself. You can leave this page.
                </p>
              </div>
            )}
          </Grow>
        </div>
        <div className="tray-foot form-foot">
          <Grow>
            <span className={error ? 'problem' : busy ? 'sheen' : undefined} role="status">
              {error ||
                (busy
                  ? step === 'connect'
                    ? 'Say yes in your browser'
                    : step === 'key'
                      ? 'Checking the key'
                      : 'Making the address'
                  : step === 'key'
                    ? 'It stays locked away on this computer.'
                    : '')}
            </span>
          </Grow>
          <button type="submit" className="primary" disabled={busy || !ready}>
            {step === 'confirm'
              ? 'Open inbox'
              : step === 'name'
                ? 'Make address'
                : step === 'connect'
                  ? 'Connect Cloudflare'
                  : 'Continue'}
          </button>
        </div>
      </div>
    </form>
  )
}
