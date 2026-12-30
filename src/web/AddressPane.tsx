import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { KEY_PAGE } from '../shared/cloudflare.ts'
import { dayOf, type Plan, type Warning } from '../shared/health.ts'
import type { Account, AddressPatch, Alias, Made } from '../shared/types.ts'
import { Field } from './AddAccount.tsx'
import { bridge, engine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Shift, Unfold } from './motion.tsx'
import { Head, Line, More, open } from './Panel.tsx'
import { fail, get, goAccount, openPanel, toast, useApp } from './store.ts'
import { IconButton, Pick, Switch } from './ui.tsx'

const DASH = 'https://dash.cloudflare.com/?to=/:account'
const PLACES = {
  plan: `${DASH}/billing`,
  domain: `${DASH}/registrar/domains`,
  mail: `${DASH}/:zone/email/routing/overview`,
}
/** The page asks again when the last answer is older than this. */
const STALE = 10 * 60_000

const PLAN: Record<Plan['state'], (day: string) => string> = {
  on: (day) => (day ? `Renews on ${day}` : 'Active'),
  ends: (day) => `Ends on ${day}`,
  unpaid: () => 'Not paid',
  over: () => 'Ended',
  none: () => 'Free plan',
}

const FIXES: Record<Warning['fix'], string> = {
  connect: 'Connect',
  plan: 'Open Cloudflare',
  domain: 'Open Cloudflare',
  repair: 'Set it right',
}

/** An address from Cloudflare: how it writes, what it gets, and how it is doing there. */
export function AddressPane({ account, alias }: { account: Account; alias: Alias }) {
  const { address, health } = alias
  const domain = address.split('@')[1] ?? ''
  const accounts = useApp((s) => s.accounts).filter((one) => one.provider !== 'resend')
  const [name, setName] = useState(alias.name)
  const [signature, setSignature] = useState(alias.signature ?? '')
  /** What was just switched, until Cloudflare has said yes. */
  const [soon, setSoon] = useState<{ sends?: boolean; off?: boolean; all?: boolean } | null>(null)
  const [connect, setConnect] = useState(true)
  const [asksKey, setAsksKey] = useState(false)
  const [key, setKey] = useState('')
  const [sure, setSure] = useState(false)
  const latest = useRef({ name, signature })
  latest.current = { name, signature }
  useLayoutEffect(
    () => () => {
      const now = latest.current
      if (now.name !== alias.name || now.signature !== (alias.signature ?? ''))
        engine.tuneAddress(account.id, address, now).catch(fail)
    },
    [account.id, address],
  )
  useEffect(() => {
    if (Date.now() - (health?.checked ?? 0) > STALE) engine.checkAddress(address).catch(() => {})
    engine.cloudflare(domain).then(
      (it) => setConnect(it.connect),
      () => {},
    )
  }, [address])

  const run = (job: Promise<unknown>, now: typeof soon = {}) => {
    setSoon(now)
    void job.catch(fail).finally(() => setSoon(null))
  }
  const tune = (patch: AddressPatch) => engine.tuneAddress(account.id, address, patch)
  const settle = ({ state }: Made, done: string) =>
    toast(state === 'confirm' ? 'Click the link in the mail from Cloudflare' : done)
  const move = async (to: number) => {
    const here = get().only === address
    const made = await engine.moveAddress(account.id, address, to)
    settle(made, `It lands in ${accounts.find((one) => one.id === to)?.email} now`)
    if (made.state === 'ready' && here) void goAccount(to, address)
  }
  const signIn = async () => {
    if (!connect) return setAsksKey(true)
    toast('Say yes in your browser')
    await engine.cloudflareConnect(domain)
    toast('Connected')
  }
  const fix = ({ fix: how }: Warning) => {
    if (how === 'connect') run(signIn())
    else if (how === 'repair')
      run(engine.repairAddress(account.id, address).then((made) => settle(made, 'It works again')))
    else bridge.openExternal(PLACES[how])
  }

  const off = soon?.off ?? !!alias.off
  const sends = soon?.sends ?? alias.by === 'cloudflare'
  const plan = health?.plan
  const { until = 0, renews, seller = '' } = health?.domain ?? {}
  const warnings = health?.warnings ?? []
  const elsewhere = !!seller && seller !== 'Cloudflare'
  return (
    <>
      <Head title={address} back="accounts" />
      <Unfold open={warnings.length > 0}>
        <div className="panel-part">
          {warnings.map((one) => (
            <div key={one.id} className="setting alarm" data-bad={one.bad || undefined}>
              <Icon name="alert-circle" size={16} />
              <span>
                {one.title}
                <em>{one.text}</em>
              </span>
              {!(one.fix === 'domain' && elsewhere) && (
                <button
                  type="button"
                  className="text-button strong"
                  disabled={!!soon}
                  onClick={() => fix(one)}
                >
                  {FIXES[one.fix]}
                </button>
              )}
            </div>
          ))}
        </div>
      </Unfold>
      <Unfold open={asksKey}>
        <form
          className="panel-part padded"
          onSubmit={(event) => {
            event.preventDefault()
            run(
              engine.cloudflareKey(domain, key).then(() => {
                setKey('')
                setAsksKey(false)
              }),
            )
          }}
        >
          <Field label="New key">
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              maxLength={400}
              value={key}
              placeholder="Paste it here"
              onChange={(event) => setKey(event.target.value)}
            />
            <button type="submit" className="text-button strong late" disabled={!key.trim()}>
              Save
            </button>
          </Field>
          <p className="help">
            <button type="button" className="link" onClick={() => bridge.openExternal(KEY_PAGE)}>
              Make a key
            </button>{' '}
            at Cloudflare and paste it here.
          </p>
        </form>
      </Unfold>
      <div className="panel-part padded">
        <Field label="Your name">
          <input
            value={name}
            placeholder={account.name || 'Your name'}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Signature">
          <textarea
            rows={3}
            value={signature}
            placeholder={account.signature || 'Your name\nyour-site.com'}
            onChange={(event) => setSignature(event.target.value)}
          />
        </Field>
      </div>
      <div className="panel-part">
        <Line
          label="Lands in"
          {...(alias.moving ? { note: `${alias.moving} has to click the link first` } : {})}
        >
          <Pick<number>
            label="Lands in"
            value={account.id}
            options={accounts.map((one) => ({ value: one.id, label: one.email }))}
            onChange={(to) => to !== account.id && run(move(to))}
          />
        </Line>
        <Line label="Get mail">
          <Switch
            label="Get mail"
            on={!off}
            onChange={(on) => run(tune({ off: !on }), { off: !on })}
          />
        </Line>
        <Line label="Send from it" note="Needs Cloudflare’s paid plan">
          <Switch
            label="Send from it"
            on={sends}
            onChange={(on) => run(engine.sendFrom(account.id, address, on), { sends: on })}
          />
        </Line>
        <Line label={`Everything else @${domain}`} note="Any other name lands here too">
          <Switch
            label={`Everything else @${domain}`}
            on={soon?.all ?? !!alias.all}
            onChange={(all) => run(tune({ all }), { all })}
          />
        </Line>
      </div>
      <div className="panel-part">
        {until > 0 && (
          <Line label="Domain">
            <small data-bad={until < Date.now() || undefined}>
              {renews ? 'Renews by itself, paid' : 'Paid'} until {dayOf(until)}
            </small>
          </Line>
        )}
        <Line label="Paid plan">
          {plan ? (
            <small data-bad={plan.state === 'unpaid' || plan.state === 'over' || undefined}>
              {PLAN[plan.state](plan.until ? dayOf(plan.until) : '')}
            </small>
          ) : health?.asks ? (
            <button
              type="button"
              className="text-button"
              disabled={!!soon}
              onClick={() => run(signIn())}
            >
              Let Keni Mail see it
            </button>
          ) : (
            <small>Keni Mail can’t see it</small>
          )}
        </Line>
        <Line label="Connection">
          <small data-bad={health?.lost || undefined}>
            {!health ? 'Checking' : health.lost ? 'Stopped' : 'Works'}
            {!!health?.keyEnds && !health.lost && `, key until ${dayOf(health.keyEnds)}`}
          </small>
        </Line>
      </div>
      <More>
        <button
          type="button"
          className="setting link-row"
          disabled={!!soon}
          onClick={() => run(signIn())}
        >
          <span>Connect Cloudflare again</span>
        </button>
        {(
          [
            ['Mail settings at Cloudflare', PLACES.mail],
            ['Plan and payment', PLACES.plan],
            ...(elsewhere ? [] : [['Domain renewal', PLACES.domain] as const]),
          ] as const
        ).map(([label, url]) => (
          <button
            key={label}
            type="button"
            className="setting link-row"
            onClick={() => bridge.openExternal(url)}
          >
            <span>{label}</span>
          </button>
        ))}
      </More>
      <Shift className="panel-foot" now={String(sure)}>
        {sure ? (
          <>
            <p className="help">New mail to it bounces. What’s there stays.</p>
            <button type="button" className="text-button" onClick={() => setSure(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="text-button danger"
              disabled={!!soon}
              onClick={() =>
                run(engine.dropAddress(account.id, address).then(() => open('accounts')))
              }
            >
              Delete
            </button>
          </>
        ) : (
          <button type="button" className="text-button danger" onClick={() => setSure(true)}>
            Delete address…
          </button>
        )}
      </Shift>
    </>
  )
}

const urgent = (alias: Alias) => alias.health?.warnings.filter((one) => !one.hushed) ?? []

/** Whether an address needs a look. */
export const isTroubled = (alias: Alias) => urgent(alias).length > 0

/** Says above the list what will stop soon. */
export function AddressLine() {
  const accountId = useApp((s) => s.accountId)
  const only = useApp((s) => s.only)
  const accounts = useApp((s) => s.accounts)
  const [first] = accounts
    .filter((one) => !accountId || one.id === accountId)
    .flatMap((one) => one.aliases)
    .filter((one) => !only || one.address === only)
    .flatMap((one) => urgent(one).map((warning) => ({ ...warning, address: one.address })))
    .sort((a, b) => Number(b.bad) - Number(a.bad))
  return (
    <Unfold open={!!first}>
      {first && (
        <div className={first.bad ? 'trouble-line' : 'trouble-line calm'} role="status">
          <Icon name="alert-circle" size={16} />
          <span data-tip={first.text}>{first.title}</span>
          <button
            type="button"
            className="text-button strong"
            onClick={() => openPanel(`address:${first.address}`)}
          >
            Look
          </button>
          <IconButton
            icon="x"
            label="Hide for a week"
            onClick={() => void engine.hushWarning(first.id)}
          />
        </div>
      )}
    </Unfold>
  )
}
