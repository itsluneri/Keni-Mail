import type { Alias } from './types.ts'

/** What Keni Mail last heard about an address from Cloudflare and about its domain. */
export type Facts = {
  checked: number
  /** Connected with a sign-in, not with a key. */
  signin: boolean
  /** Cloudflare doesn’t take the key or sign-in anymore. */
  lost?: boolean
  /** When the key stops. 0 is never. */
  keyEnds?: number
  /** Why mail doesn’t arrive the way it should. */
  rule?: 'gone' | 'off' | 'moved' | 'records' | 'zone'
  goes?: string
  /** Missing when Keni Mail may not see it. */
  plan?: Plan
  /** A mail didn’t go out because the paid plan is missing. */
  refused?: boolean
  domain?: { until: number; seller: string; renews?: boolean; read: number }
}
export type Plan = {
  name: string
  state: 'on' | 'ends' | 'unpaid' | 'over' | 'none'
  until: number
}

export type Warning = {
  id: string
  title: string
  text: string
  bad: boolean
  fix: 'connect' | 'plan' | 'domain' | 'repair'
  /** Put away for a while. The page of the address still shows it. */
  hushed?: boolean
}

const DAY = 86_400_000
const near = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const far = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export const dayOf = (at: number, now = Date.now()) =>
  (Math.abs(at - now) < 300 * DAY ? near : far).format(at)

const domainOf = (address: string) => address.split('@')[1] ?? ''

/** Everything about an address that will stop soon or has stopped already, the worst first. */
export function warningsOf(
  { address, by, off }: Pick<Alias, 'address' | 'by' | 'off'>,
  facts: Facts,
  now = Date.now(),
): Warning[] {
  const out: Warning[] = []
  const domain = domainOf(address)
  const sends = by === 'cloudflare'
  const add = (
    kind: string,
    bad: boolean,
    fix: Warning['fix'],
    title: string,
    text: string,
    at = 0,
  ) => out.push({ id: `${kind}:${address}:${at}:${bad ? 1 : 0}`, title, text, bad, fix })

  const { rule, goes, plan } = facts
  if (rule === 'zone')
    add(
      'zone',
      true,
      'domain',
      `${domain} isn’t active at Cloudflare`,
      `Mail to ${address} doesn’t arrive until it is.`,
    )
  else if (rule === 'gone')
    add(
      'gone',
      true,
      'repair',
      `${address} is missing at Cloudflare`,
      'Somebody deleted it there, so its mail doesn’t arrive.',
    )
  else if (rule === 'moved')
    add(
      'moved',
      true,
      'repair',
      `Mail to ${address} goes somewhere else`,
      goes ? `At Cloudflare it now goes to ${goes}.` : 'Somebody changed that at Cloudflare.',
    )
  else if (rule === 'off' && !off)
    add(
      'off',
      true,
      'repair',
      `${address} is turned off at Cloudflare`,
      'Its mail doesn’t arrive until it’s on again.',
    )
  else if (rule === 'records')
    add(
      'records',
      true,
      'repair',
      `${domain} has the wrong mail records`,
      `Mail to ${address} may not arrive.`,
    )

  const needs = sends
    ? `Without it you can’t send from ${address}.`
    : 'Mail still arrives, but you can’t change anything here.'
  if (facts.lost)
    add(
      'lost',
      sends,
      'connect',
      facts.signin ? 'Cloudflare signed Keni Mail out' : `The Cloudflare key for ${domain} stopped`,
      `Connect it again. ${needs}`,
    )
  else if (facts.keyEnds && facts.keyEnds - now < 14 * DAY)
    add(
      'key',
      facts.keyEnds - now < 3 * DAY,
      'connect',
      `The Cloudflare key for ${domain} stops on ${dayOf(facts.keyEnds, now)}`,
      `Connect it again before that. ${needs}`,
      facts.keyEnds,
    )

  if (sends && plan?.state === 'unpaid')
    add(
      'unpaid',
      true,
      'plan',
      'Cloudflare couldn’t charge you',
      `Pay your plan there, or you can’t send from ${address} anymore.`,
    )
  else if (sends && plan?.state === 'over')
    add(
      'over',
      true,
      'plan',
      'Your Cloudflare plan has ended',
      `You can’t send from ${address} without it. Mail still arrives.`,
    )
  else if (sends && plan?.state === 'ends' && plan.until - now < 30 * DAY)
    add(
      'ends',
      plan.until - now < 7 * DAY,
      'plan',
      `Your Cloudflare plan ends on ${dayOf(plan.until, now)}`,
      `After that you can’t send from ${address}. Mail still arrives.`,
      plan.until,
    )
  else if (sends && facts.refused && plan?.state !== 'on')
    add(
      'refused',
      true,
      'plan',
      `Cloudflare doesn’t send from ${address}`,
      'It only sends to other people on the paid plan. Mail still arrives.',
    )

  const { until = 0, renews, seller = '' } = facts.domain ?? {}
  // Most sellers renew weeks before the end, so a domain that is this close needs a look.
  const early = renews ? 3 : renews === false ? 45 : 21
  if (until && until - now < early * DAY) {
    const over = until <= now
    add(
      'domain',
      until - now < 7 * DAY,
      'domain',
      `${domain} ${over ? 'ran' : 'runs'} out on ${dayOf(until, now)}`,
      over
        ? `Renew it${seller && ` at ${seller}`} right away, or somebody else can take it.`
        : renews === false
          ? `Renew it${seller && ` at ${seller}`}, or mail to ${address} stops.`
          : `It should have been renewed by now. Check it${seller && ` at ${seller}`}, or mail to ${address} stops.`,
      until,
    )
  }
  return out.sort((a, b) => Number(b.bad) - Number(a.bad))
}
