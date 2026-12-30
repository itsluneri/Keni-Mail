import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Discovery, Preferred, Security, Server } from '../shared/types.ts'
import { Avatar } from './Avatar.tsx'
import { CloudflareAddress } from './CloudflareAddress.tsx'
import { bridge, engine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Fold, Grow, Swap } from './motion.tsx'
import { NewAddress } from './NewAddress.tsx'
import { goAccount, goList, saveSettings, useApp } from './store.ts'
import { Choice, IconButton } from './ui.tsx'

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field wide">
      <span>{label}</span>
      {children}
    </label>
  )
}

function ServerFields({
  label,
  value,
  onChange,
}: {
  label: string
  value: Server
  onChange(value: Server): void
}) {
  const local = /^(localhost|127\.0\.0\.1)$/.test(value.host)
  const options: [Security, string][] = [
    ['tls', 'SSL/TLS'],
    ['starttls', 'STARTTLS'],
    ...(local ? [['none', 'None'] as [Security, string]] : []),
  ]
  return (
    <div className="server">
      <Field label={label}>
        <input
          required
          spellCheck={false}
          value={value.host}
          onChange={(event) => onChange({ ...value, host: event.target.value.trim() })}
        />
      </Field>
      <input
        required
        className="port"
        aria-label={`${label} port`}
        inputMode="numeric"
        value={value.port || ''}
        onChange={(event) =>
          onChange({ ...value, port: Number(event.target.value.replace(/\D/g, '')) })
        }
      />
      <Choice
        label={`${label} security`}
        value={value.security}
        options={options}
        onChange={(security) => onChange({ ...value, security })}
      />
    </div>
  )
}

const HOWTO = {
  outlook: {
    name: 'Microsoft',
    url: 'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
    text: 'Microsoft asks every mail app for a client ID. It’s free and you only do this once. Register an app for personal and work accounts, add http://localhost as a redirect under Mobile and desktop, then paste the Application ID here.',
  },
  gmail: {
    name: 'Google',
    url: 'https://console.cloud.google.com/apis/credentials',
    text: 'You only do this once. In Google Cloud, create an OAuth client of the type Desktop app, turn on the Gmail API and add yourself as a test user. Then paste the ID and secret here.',
  },
}

export function ClientId({ provider }: { provider: 'gmail' | 'outlook' }) {
  const settings = useApp((s) => s.settings)
  const [id, setId] = useState(
    (provider === 'gmail' ? settings?.googleClientId : settings?.microsoftClientId) ?? '',
  )
  const [secret, setSecret] = useState('')
  return (
    <>
      <Field label="Client ID">
        <input
          spellCheck={false}
          value={id}
          placeholder={provider === 'gmail' ? '…apps.googleusercontent.com' : 'Paste it here'}
          onChange={(event) => {
            setId(event.target.value)
            const value = event.target.value.trim()
            void saveSettings(
              provider === 'gmail' ? { googleClientId: value } : { microsoftClientId: value },
            )
          }}
        />
      </Field>
      {provider === 'gmail' && (
        <Field label="Client secret">
          <input
            type="password"
            autoComplete="off"
            value={secret}
            placeholder={settings?.googleClientSecret ? 'Saved' : ''}
            onChange={(event) => {
              setSecret(event.target.value)
              void saveSettings({ googleClientSecret: event.target.value.trim() })
            }}
          />
        </Field>
      )}
    </>
  )
}

type Kind = {
  name: string
  site: string
  hint: string
  need: string
  as?: Preferred
}

export const KINDS: Kind[] = [
  {
    name: 'Gmail',
    site: 'google.com',
    hint: 'you@gmail.com',
    need: 'Use an app password, not your normal one. You need 2-Step Verification for that.',
  },
  {
    name: 'Outlook',
    site: 'microsoft.com',
    hint: 'you@outlook.com',
    need: 'Sign in with Microsoft. You need a free client ID first.',
  },
  {
    name: 'IONOS',
    site: 'ionos.com',
    hint: 'you@your-domain.com',
    need: 'Use the mailbox password, not your IONOS login.',
  },
  {
    name: 'iCloud',
    site: 'apple.com',
    hint: 'you@icloud.com',
    need: 'Use an app-specific password from your Apple account.',
  },
  {
    name: 'GMX, WEB.DE',
    site: 'gmx.net',
    hint: 'you@gmx.net',
    need: 'Use your normal password. Turn on IMAP in your mailbox settings first.',
  },
  {
    name: 'Proton',
    site: 'proton.me',
    hint: 'you@proton.me',
    need: 'Needs a paid plan and Proton Bridge open on this computer.',
    as: 'proton',
  },
  {
    name: 'Spacemail',
    site: 'spaceship.com',
    hint: 'you@your-domain.com',
    need: 'Use the mailbox password, not your Spaceship login.',
    as: 'spacemail',
  },
  {
    name: 'Resend',
    site: 'resend.com',
    hint: 'you@your-domain.com',
    need: 'You need a Resend inbox and an API key with full access.',
    as: 'resend',
  },
  {
    name: 'Other',
    site: '',
    hint: 'you@your-domain.com',
    need: 'Use your mailbox password. The servers are usually found for you.',
  },
]

export function AddAccount({
  onAdded = goAccount,
  onBack = goList,
}: {
  onAdded?(id: number): void
  onBack?(): void
}) {
  const first = useApp((s) => s.welcome)
  const settings = useApp((s) => s.settings)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [found, setFound] = useState<Discovery | null>(null)
  const [manual, setManual] = useState(false)
  const [oauth, setOauth] = useState(false)
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [kind, setKind] = useState<Kind | null>(null)
  const address = useRef<HTMLInputElement>(null)

  const [making, setMaking] = useState(false)
  /** The address that is made at Cloudflare. Before the @ it can still be empty. */
  const [cloud, setCloud] = useState('')
  const [wish, setWish] = useState('')

  const back = () =>
    cloud ? setCloud('') : making ? setMaking(false) : found ? setFound(null) : onBack()
  useEffect(() => {
    // One step back at a time, so nothing typed gets lost.
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || (!first && !cloud && !making && !found)) return
      if (document.querySelector('.popover:not([data-leaving])')) return
      event.preventDefault()
      event.stopPropagation()
      back()
    }
    addEventListener('keydown', key, true)
    return () => removeEventListener('keydown', key, true)
  })

  // At Cloudflare there are no mailboxes, so its mail needs an account to go to.
  const some = useApp((s) => s.accounts.some((one) => one.provider !== 'resend'))
  const offer = !!found?.cloud && !manual

  const attempt = async (label: string, job: () => Promise<void>) => {
    setBusy(label)
    setError('')
    try {
      await job()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong.')
    } finally {
      setBusy('')
    }
  }

  const withOAuth = (on: boolean, kind: string) => {
    setOauth(on)
    setAsk(on && !(kind === 'gmail' ? settings?.googleClientId : settings?.microsoftClientId))
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const missing = event.currentTarget.querySelector<HTMLInputElement>('input:invalid')
    if (missing) {
      missing.focus()
      return setError(missing.dataset['need'] ?? 'Fill in both mail servers.')
    }
    if (!found)
      return void attempt('Looking up your provider', async () => {
        const it = await engine.discover(email, kind?.as)
        setFound(it)
        withOAuth(it.auth === 'oauth', it.provider)
        setManual(it.source === 'none' && !it.cloud)
      })
    if (offer) {
      if (some) return setCloud(email.trim().toLowerCase())
      setFound(null)
      setEmail('')
      return address.current?.focus()
    }
    if (oauth) {
      const provider = found.provider === 'gmail' ? 'gmail' : 'outlook'
      return void attempt('Finish signing in in your browser', async () => {
        onAdded(await engine.addOAuth({ email, name, provider }))
      })
    }
    void attempt('Signing in', async () => {
      const id = await engine.addAccount({
        email,
        name,
        password,
        provider: found.provider,
        username: found.username || email,
        imap: found.imap,
        smtp: found.smtp,
      })
      onAdded(id)
    })
  }

  const provider = found?.provider === 'gmail' ? 'gmail' : 'outlook'
  const howto = HOWTO[provider]
  const resend = kind?.as === 'resend' || found?.provider === 'resend'
  const intro = !found
    ? 'Pick your provider, or just type your address.'
    : offer
      ? 'There’s no mailbox for this address yet.'
      : oauth
        ? `Sign in with ${howto.name} to finish.`
        : found.provider === 'resend'
          ? 'Paste your API key to finish.'
          : found.source === 'none'
            ? 'Enter your password and mail servers.'
            : 'Enter your password to finish.'
  const servers = found && !oauth && !manual && !offer && found.provider !== 'resend'

  return (
    <section className={first ? 'welcome-form' : 'pane'}>
      <div className="compose-back">
        <IconButton icon="arrow-left" label="Back  Esc" onClick={back} />
      </div>
      <div className="page">
        <Swap page={cloud ? 'cloud' : making ? 'new' : 'add'}>
          {cloud ? (
            <CloudflareAddress address={cloud} name={name} />
          ) : making ? (
            <NewAddress
              onCloudflare={(domain) => setCloud(`@${domain}`)}
              onDone={(domain, as) => {
                setMaking(false)
                setFound(null)
                setEmail('')
                setWish(`hello@${domain}`)
                setKind(KINDS.find((one) => one.as && one.as === as) ?? null)
              }}
            />
          ) : (
            <form className="column form" noValidate onSubmit={submit}>
              <h1>{first ? 'Add your account' : 'Add an account'}</h1>
              <p className="intro">{intro}</p>
              <Fold open={!found}>
                <div className="kinds" role="group" aria-label="Provider">
                  {KINDS.map((one) => (
                    <button
                      key={one.name}
                      type="button"
                      aria-pressed={kind === one}
                      onClick={() => {
                        setKind(kind === one ? null : one)
                        setFound(null)
                        setError('')
                        setWish('')
                        address.current?.focus()
                      }}
                    >
                      {one.site ? (
                        <Avatar site={one.site} size={24}>
                          <Icon name="mail" size={20} />
                        </Avatar>
                      ) : (
                        <Icon name="globe" size={20} />
                      )}
                      <span>{one.name}</span>
                    </button>
                  ))}
                </div>
              </Fold>
              <div className="tray">
                <div className="paper fields">
                  <Grow>
                    <Field label="Email">
                      <input
                        ref={address}
                        type="email"
                        required
                        data-need="Enter your full email address."
                        autoFocus
                        spellCheck={false}
                        value={email}
                        placeholder={wish || (kind?.hint ?? 'you@your-domain.com')}
                        onChange={(event) => {
                          setEmail(event.target.value)
                          setFound(null)
                          setError('')
                        }}
                      />
                    </Field>
                    {!resend && (
                      <Field label="Your name">
                        <input
                          value={name}
                          placeholder="Optional, shown on mail you send"
                          onChange={(event) => {
                            setName(event.target.value)
                            setError('')
                          }}
                        />
                      </Field>
                    )}
                    {offer && (
                      <div className="appear">
                        <p className="help">
                          {email.split('@')[1]} is at Cloudflare.{' '}
                          {some
                            ? `Keni Mail can make ${email.trim()} there for you. Its mail lands in an account you already have.`
                            : `It has no mailboxes, so add another account first, like Gmail. Then Keni Mail can make ${email.trim()} and put its mail there.`}
                        </p>
                        <p className="help">
                          Is there a mailbox after all?{' '}
                          <button type="button" className="link" onClick={() => setManual(true)}>
                            Type in its servers
                          </button>
                        </p>
                      </div>
                    )}
                    {found && !oauth && !offer && (
                      <div className="appear">
                        <Field label={found.provider === 'resend' ? 'API key' : 'Password'}>
                          <input
                            type="password"
                            required
                            data-need={
                              found.provider === 'resend'
                                ? 'Paste the API key.'
                                : 'Enter the password.'
                            }
                            autoFocus
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                          />
                        </Field>
                        {found.help && (
                          <p className="help">
                            {found.help}{' '}
                            {found.helpUrl && (
                              <button
                                type="button"
                                className="link"
                                onClick={() => bridge.openExternal(found.helpUrl)}
                              >
                                {found.provider === 'gmail'
                                  ? 'Get an app password'
                                  : found.provider === 'resend'
                                    ? 'Get an API key'
                                    : 'Open the page'}
                              </button>
                            )}
                          </p>
                        )}
                        {found.source === 'none' && (
                          <p className="help">
                            We couldn’t find the mail servers for this domain. Your provider’s help
                            page should list them under IMAP and SMTP.
                          </p>
                        )}
                        {found.provider !== 'resend' && manual && (
                          <div className="appear">
                            <Field label="Username">
                              <input
                                required
                                data-need="Enter the username. It’s usually your email address."
                                spellCheck={false}
                                value={found.username}
                                onChange={(event) =>
                                  setFound({ ...found, username: event.target.value })
                                }
                              />
                            </Field>
                            <ServerFields
                              label="Incoming"
                              value={found.imap}
                              onChange={(imap) => setFound({ ...found, imap })}
                            />
                            <ServerFields
                              label="Outgoing"
                              value={found.smtp}
                              onChange={(smtp) => setFound({ ...found, smtp })}
                            />
                          </div>
                        )}
                        {found.provider === 'gmail' && (
                          <p className="help">
                            Using Google Workspace?{' '}
                            <button
                              type="button"
                              className="link"
                              onClick={() => withOAuth(true, 'gmail')}
                            >
                              Use Google sign-in
                            </button>
                          </p>
                        )}
                      </div>
                    )}
                    {found && oauth && (ask || found.provider === 'gmail') && (
                      <div className="appear">
                        {ask && (
                          <>
                            <p className="help">
                              {howto.text}{' '}
                              <button
                                type="button"
                                className="link"
                                onClick={() => bridge.openExternal(howto.url)}
                              >
                                Open the page
                              </button>
                            </p>
                            <ClientId provider={provider} />
                          </>
                        )}
                        {found.provider === 'gmail' && (
                          <p className="help">
                            <button
                              type="button"
                              className="link"
                              onClick={() => withOAuth(false, 'gmail')}
                            >
                              Use an app password
                            </button>
                          </p>
                        )}
                      </div>
                    )}
                  </Grow>
                </div>
                <div className="tray-foot form-foot">
                  <Grow>
                    <span
                      key={busy || error || (found ? 'found' : kind?.name)}
                      role="status"
                      className={busy ? 'sheen' : error ? 'problem' : undefined}
                    >
                      {busy ||
                        error ||
                        (!found && (kind?.need ?? 'Works with any mailbox that has IMAP.')) ||
                        (servers && (
                          <>
                            {found.imap.host} and {found.smtp.host}{' '}
                            <button type="button" className="link" onClick={() => setManual(true)}>
                              Change
                            </button>
                          </>
                        ))}
                    </span>
                  </Grow>
                  <button type="submit" className="primary" disabled={!!busy}>
                    {!found
                      ? 'Continue'
                      : offer
                        ? some
                          ? 'Make it at Cloudflare'
                          : 'Add another account'
                        : oauth
                          ? `Sign in with ${howto.name}`
                          : 'Add account'}
                  </button>
                </div>
              </div>
              {!found && (
                <button type="button" className="text-button make" onClick={() => setMaking(true)}>
                  Set up a new address on your own domain
                  <Icon name="chevron-right" size={14} />
                </button>
              )}
            </form>
          )}
        </Swap>
      </div>
    </section>
  )
}
