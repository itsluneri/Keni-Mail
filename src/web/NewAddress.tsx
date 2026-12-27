import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { DomainInfo, Preferred } from '../shared/types.ts'
import { Avatar } from './Avatar.tsx'
import { bridge, engine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Grow } from './motion.tsx'

type Host = { name: string; site: string; text: string; url: string; as?: Preferred }

const HOSTS: Host[] = [
  {
    name: 'Spacemail',
    site: 'spaceship.com',
    text: 'Simple mailboxes',
    url: 'https://www.spaceship.com/',
    as: 'spacemail',
  },
  {
    name: 'Resend',
    site: 'resend.com',
    text: 'If your app sends with it',
    url: 'https://resend.com/inboxes',
    as: 'resend',
  },
  {
    name: 'Fastmail',
    site: 'fastmail.com',
    text: 'A full mail service',
    url: 'https://www.fastmail.com/features/domains/',
  },
  {
    name: 'Migadu',
    site: 'migadu.com',
    text: 'For many addresses',
    url: 'https://www.migadu.com/',
  },
]

const Go = ({ url, children }: { url: string; children: string }) => (
  <button type="button" className="link" onClick={() => bridge.openExternal(url)}>
    {children}
  </button>
)

export function NewAddress({ onDone }: { onDone(domain: string, as?: Preferred): void }) {
  const [text, setText] = useState('')
  const [info, setInfo] = useState<DomainInfo | null>(null)
  const [host, setHost] = useState<Host | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [looked, setLooked] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  const ready = !!info?.mail && !info.forwards
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy || !text.trim()) return
    if (ready) return onDone(info.domain, info.as || undefined)
    setBusy(true)
    setError('')
    engine
      .domain(text)
      .then((found) => {
        setInfo(found)
        setLooked(looked + 1)
      })
      .catch((problem: Error) => setError(problem.message))
      .finally(() => setBusy(false))
  }
  const where = info?.hostUrl ? <Go url={info.hostUrl}>{info.host}</Go> : info?.host || 'the place'

  return (
    <form className="column form steady" noValidate onSubmit={submit}>
      <h1>Make an address</h1>
      <p className="intro">For a domain you own, like hello@your-domain.com.</p>
      <div className="tray">
        <div className="paper fields">
          <Grow>
            <label className="field wide">
              <span>Your domain</span>
              <input
                ref={input}
                spellCheck={false}
                autoCapitalize="off"
                value={text}
                placeholder="your-domain.com"
                onChange={(event) => {
                  setText(event.target.value)
                  setInfo(null)
                  setError('')
                  setLooked(0)
                }}
              />
            </label>
            {info && !info.there && (
              <p className="help">
                {info.domain} isn’t registered yet. Buy it first, for example at{' '}
                <Go url="https://www.cloudflare.com/products/registrar/">Cloudflare</Go> or{' '}
                <Go url="https://porkbun.com/">Porkbun</Go>, then come back.
              </p>
            )}
            {ready && (
              <p className="help">
                Mail for {info.domain} goes to {info.mail}. Make the address in your account there
                if you haven’t yet, then add it here.
              </p>
            )}
            {info?.there && !ready && (
              <>
                <p className="help">
                  {info.forwards
                    ? `${info.mail} only forwards mail for ${info.domain}. To write from it too, you need a mailbox. Who should keep it?`
                    : `${info.domain} has no mail yet. Who should keep it?`}
                </p>
                <div className="hosts" role="radiogroup" aria-label="Mail service">
                  {HOSTS.map((one) => (
                    <button
                      key={one.name}
                      type="button"
                      role="radio"
                      aria-checked={one === host}
                      onClick={() => setHost(one)}
                    >
                      <Avatar site={one.site} size={24}>
                        <Icon name="mail" size={20} />
                      </Avatar>
                      <span>
                        <strong>{one.name}</strong>
                        <small>{one.text}</small>
                      </span>
                    </button>
                  ))}
                </div>
                {host && (
                  <ol className="guide">
                    <li>
                      <span>
                        Open <Go url={host.url}>{host.name}</Go> and add {info.domain} there.
                      </span>
                    </li>
                    <li>
                      <span>
                        It shows you a few DNS records, called MX, SPF and DKIM. Copy them to{' '}
                        {where}
                        {info.host
                          ? ', where your domain is managed'
                          : ' where you manage your domain'}
                        .
                      </span>
                    </li>
                    <li>
                      <span>Create the address there, like hello@{info.domain}.</span>
                    </li>
                    <li>
                      <span>Come back and check. New records can take a few minutes.</span>
                    </li>
                  </ol>
                )}
              </>
            )}
          </Grow>
        </div>
        <div className="tray-foot form-foot">
          <span className={error ? 'problem' : busy ? 'sheen' : undefined} role="status">
            {error ||
              (busy
                ? 'Looking at your domain'
                : looked > 1 && info?.there && !ready
                  ? 'No mail service found yet.'
                  : '')}
          </span>
          <button type="submit" className="primary" disabled={busy || !text.trim()}>
            {ready ? 'Add the address' : info ? 'Check again' : 'Check'}
          </button>
        </div>
      </div>
    </form>
  )
}
