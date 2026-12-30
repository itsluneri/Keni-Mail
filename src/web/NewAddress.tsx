import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { DomainInfo, Preferred } from '../shared/types.ts'
import { Avatar } from './Avatar.tsx'
import { bridge, engine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Grow } from './motion.tsx'
import { useApp } from './store.ts'

type Host = { name: string; site: string; text: string; url: string; as?: Preferred }

const CLOUDFLARE: Host = {
  name: 'Cloudflare',
  site: 'cloudflare.com',
  text: 'Free, no new mailbox',
  url: '',
}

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
    text: 'Good if your app uses it',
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

export function NewAddress({
  onDone,
  onCloudflare,
}: {
  onDone(domain: string, as?: Preferred): void
  onCloudflare(domain: string): void
}) {
  // Cloudflare has no mailboxes, so the mail needs an account to go to.
  const some = useApp((s) => s.accounts.some((one) => one.provider !== 'resend'))
  const [text, setText] = useState('')
  const [info, setInfo] = useState<DomainInfo | null>(null)
  const [host, setHost] = useState<Host | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [looked, setLooked] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => input.current?.focus(), [])

  const ready = !!info?.mail && !info.forwards
  const cloud = some && !!info && !ready && (info.forwards || info.host === 'Cloudflare')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy || !text.trim()) return
    if (ready) return onDone(info.domain, info.as || undefined)
    if (info && host === CLOUDFLARE) return onCloudflare(info.domain)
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
      <h1>Set up a new address</h1>
      <p className="intro">For a domain you already own.</p>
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
                  setHost(null)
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
                {info.mail} handles mail for {info.domain}. Create the address in your account
                there, then add it here.
              </p>
            )}
            {info?.there && !ready && (
              <>
                <p className="help">
                  {cloud
                    ? `${info.domain} is at Cloudflare. It can pass the mail on to an account you have, or you pick a real mailbox:`
                    : info.forwards
                      ? `${info.mail} only forwards mail for ${info.domain}. To send mail too, you need a mailbox. Pick a service:`
                      : `${info.domain} has no mail service yet. Pick one:`}
                </p>
                <div className="hosts" role="radiogroup" aria-label="Mail service">
                  {(cloud ? [CLOUDFLARE, ...HOSTS] : HOSTS).map((one) => (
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
                {host && host !== CLOUDFLARE && (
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
          <Grow>
            <span className={error ? 'problem' : busy ? 'sheen' : undefined} role="status">
              {error ||
                (busy
                  ? 'Looking up your domain'
                  : !info
                    ? 'We’ll look up who handles its mail.'
                    : looked > 1 && info.there && !ready
                      ? 'No mail service found yet.'
                      : '')}
            </span>
          </Grow>
          <button type="submit" className="primary" disabled={busy || !text.trim()}>
            {ready
              ? 'Add address'
              : info && host === CLOUDFLARE
                ? 'Continue'
                : info
                  ? 'Check again'
                  : 'Check'}
          </button>
        </div>
      </div>
    </form>
  )
}
