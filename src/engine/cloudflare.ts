import { RIGHTS, type Right } from '../shared/cloudflare.ts'
import type { Facts, Plan } from '../shared/health.ts'

const API = 'https://api.cloudflare.com/client/v4'
/** Another service has the mail of this domain. */
const TAKEN = 2008
/** Only the paid plan sends to other people. */
export const UNPAID = 10208

type Zone = { id: string; name: string; status: string; account: { id: string } }
type Goal = { id: string; email: string; verified: string | null }
type Rule = {
  id: string
  name?: string
  enabled: boolean
  priority?: number
  matchers: { type: string; field?: string; value?: string }[]
  actions: { type: string; value?: string[] }[]
}
type Subscription = {
  state?: string
  current_period_end?: string
  rate_plan?: { id?: string; public_name?: string }
}
type Answer<T> = {
  success?: boolean
  result?: T
  errors?: { code?: number; message?: string }[]
  result_info?: { total_pages?: number }
}

/** `status` is 0 when Cloudflare couldn’t be reached. */
export class Refusal extends Error {
  readonly status: number
  readonly code: number
  /** What Cloudflare itself said. */
  readonly said: string
  constructor(text: string, status: number, code = 0, cause?: unknown, said = '') {
    super(text, { cause })
    this.status = status
    this.code = code
    this.said = said
  }
}

/** What a plan means for sending, the best one first. */
const PLANS = ['on', 'ends', 'unpaid', 'over', 'none'] as const
const STATES: Record<string, Plan['state']> = {
  Paid: 'on',
  Provisioned: 'on',
  Trial: 'ends',
  Cancelled: 'ends',
  AwaitingPayment: 'unpaid',
  Failed: 'unpaid',
  Expired: 'over',
}

const forwards = (rule: Rule | undefined) =>
  rule?.actions.find((one) => one.type === 'forward')?.value?.[0]

const same = (one: string | undefined, other: string) => one?.toLowerCase() === other.toLowerCase()

/** Makes addresses at Cloudflare. It has no mailboxes, it only passes mail on to another one. */
export class Cloudflare {
  readonly #key: () => Promise<string>
  readonly #base: string

  constructor(key: () => Promise<string>, base = API) {
    this.#key = key
    this.#base = base
  }

  async #ask<T>(right: Right, method: string, path: string, body?: object): Promise<Answer<T>> {
    const key = await this.#key()
    let answer: Response
    try {
      answer = await fetch(`${this.#base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${key}`,
          accept: 'application/json',
          'user-agent': 'KeniMail/1.0',
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      })
    } catch (cause) {
      throw new Refusal('Cloudflare can’t be reached. Check your internet.', 0, 0, cause)
    }
    const data = (await answer.json().catch(() => ({}))) as Answer<T>
    if (answer.ok && data.success !== false) return data
    const [first] = data.errors ?? []
    const code = first?.code ?? 0
    const said = first?.message?.slice(0, 200) ?? ''
    const no = (words: string, status = answer.status) =>
      new Refusal(words, status, code, undefined, said)
    if (answer.status === 429 || answer.status >= 500)
      throw no('Cloudflare is busy right now. Try again in a moment.', 0)
    if (right === 'zone' && (answer.status === 400 || answer.status === 401))
      throw no('Cloudflare doesn’t know this key.', 401)
    if (answer.status === 401 || answer.status === 403)
      throw no(`Keni Mail isn’t allowed to do that at Cloudflare. “${RIGHTS[right]}” is missing.`)
    throw no(said || 'Cloudflare had a problem.')
  }

  async #all<T>(right: Right, path: string) {
    const out: T[] = []
    for (let page = 1; page <= 20; page++) {
      const mark = path.includes('?') ? '&' : '?'
      const { result, result_info: info } = await this.#ask<T[]>(
        right,
        'GET',
        `${path}${mark}page=${page}&per_page=50`,
      )
      out.push(...(result ?? []))
      if (page >= (info?.total_pages ?? 1)) break
    }
    return out
  }

  async zone(domain: string) {
    const list = await this.#all<Zone>('zone', `/zones?name=${encodeURIComponent(domain)}`)
    const zone = list.find((one) => same(one.name, domain))
    if (!zone) throw new Refusal(`This key can’t see ${domain}.`, 404)
    if (zone.status !== 'active')
      throw new Refusal(`${domain} isn’t active at Cloudflare yet. Try again later.`, 409)
    return zone
  }

  async #rule(zone: Zone, address: string) {
    const rules = await this.#all<Rule>('rules', `/zones/${zone.id}/email/routing/rules`)
    return rules.find((one) =>
      one.matchers.some((it) => it.type === 'literal' && same(it.value, address)),
    )
  }

  async #turnOn(zone: Zone) {
    const at = `/zones/${zone.id}/email/routing`
    const { result } = await this.#ask<{ enabled?: boolean; status?: string }>('routing', 'GET', at)
    if (result?.enabled && result.status === 'ready') return
    await this.#ask('routing', 'POST', `${at}/dns`, {}).catch((error: unknown) => {
      if (error instanceof Refusal && error.code === TAKEN)
        throw new Refusal(
          `Another service handles the mail of ${zone.name}. Make the address there, so nothing gets lost.`,
          409,
          TAKEN,
        )
      throw error
    })
  }

  /** Where mail may go. Whoever gets it has to say yes once, in a mail from Cloudflare. */
  async #goal(zone: Zone, email: string) {
    const path = `/accounts/${zone.account.id}/email/routing/addresses`
    for (const verified of [true, false]) {
      const list = await this.#all<Goal>('goals', `${path}?verified=${verified}`)
      const found = list.find((one) => same(one.email, email))
      if (found) return found
    }
    const { result } = await this.#ask<Goal>('goals', 'POST', path, { email })
    return result
  }

  /**
   * Makes the address, or says that the other mailbox has to be confirmed first. `from` is where
   * its mail may go right now, and anything else there stays untouched.
   */
  async make(
    address: string,
    to: string,
    { from = to, on = true, all = false }: { from?: string; on?: boolean; all?: boolean } = {},
  ): Promise<'ready' | 'confirm'> {
    const domain = address.split('@')[1] ?? ''
    const zone = await this.zone(domain)
    const there = await this.#rule(zone, address)
    const goes = forwards(there)
    if (there && !same(goes, to) && !same(goes, from))
      throw new Refusal(
        `${address} is there already${goes ? ` and goes to ${goes}` : ''}. Change that at Cloudflare first.`,
        409,
      )
    await this.#turnOn(zone)
    const goal = await this.#goal(zone, to)
    if (!goal?.verified) return 'confirm'
    if (all) await this.#rest(zone, on, to, from)
    if (there?.enabled === on && same(goes, to)) return 'ready'
    const rule = {
      name: address,
      enabled: on,
      priority: there?.priority ?? 0,
      matchers: [{ type: 'literal', field: 'to', value: address }],
      actions: [{ type: 'forward', value: [to] }],
    }
    const rules = `/zones/${zone.id}/email/routing/rules`
    if (there) await this.#ask('rules', 'PUT', `${rules}/${there.id}`, rule)
    else await this.#ask('rules', 'POST', rules, rule)
    return 'ready'
  }

  /** The mail to every other name at a domain. What somebody else set up there stays. */
  async #rest(zone: Zone, on: boolean, to: string, from = to) {
    const at = `/zones/${zone.id}/email/routing/rules/catch_all`
    const { result: now } = await this.#ask<Rule>('rules', 'GET', at)
    const goes = forwards(now)
    const ours = same(goes, to) || same(goes, from)
    if (!on && (!now?.enabled || !ours)) return
    if (on && now?.enabled && same(goes, to)) return
    if (on && now?.enabled && !ours && now.actions.some((one) => one.type !== 'drop'))
      throw new Refusal(
        `Other mail to ${zone.name} goes ${goes ? `to ${goes}` : 'somewhere else'} already. Change that at Cloudflare first.`,
        409,
      )
    await this.#ask('rules', 'PUT', at, {
      enabled: on,
      matchers: [{ type: 'all' }],
      actions: on ? [{ type: 'forward', value: [to] }] : [{ type: 'drop' }],
    })
  }

  async rest(domain: string, on: boolean, to: string) {
    await this.#rest(await this.zone(domain), on, to)
  }

  /** How an address is doing. What Keni Mail may not see is null, what didn’t answer is missing. */
  async check(address: string, to: string, signin: boolean) {
    const out: Pick<Facts, 'rule' | 'goes' | 'keyEnds'> & {
      plan?: Plan | null
      domain?: { until: number; seller: string; renews: boolean } | null
    } = {}
    const domain = address.split('@')[1] ?? ''
    const maybe = <T>(job: Promise<T>) =>
      job.catch((error: unknown) => (error instanceof Refusal && !error.status ? undefined : null))
    let zone: Zone
    try {
      zone = await this.zone(domain)
    } catch (error) {
      if (error instanceof Refusal && (error.status === 404 || error.status === 409))
        return { ...out, rule: 'zone' as const }
      throw error
    }
    const [routing, rule, plan, bought, key] = await Promise.all([
      maybe(
        this.#ask<{ enabled?: boolean; status?: string }>(
          'routing',
          'GET',
          `/zones/${zone.id}/email/routing`,
        ),
      ),
      maybe(this.#rule(zone, address).then((found) => ({ found }))),
      maybe(this.#plan(zone.account.id)),
      maybe(this.#bought(zone.account.id, domain)),
      signin ? null : maybe(this.#keyEnds(zone.account.id)),
    ])
    const { found } = rule ?? {}
    const goes = forwards(found)
    if (rule && !found) out.rule = 'gone'
    else if (found && !same(goes, to)) Object.assign(out, { rule: 'moved' }, goes ? { goes } : {})
    else if (found && !found.enabled) out.rule = 'off'
    else if (
      routing?.result &&
      (!routing.result.enabled || /config/.test(routing.result.status ?? ''))
    )
      out.rule = 'records'
    if (plan !== undefined) out.plan = plan
    if (bought !== undefined) out.domain = bought
    if (typeof key === 'number') out.keyEnds = key
    return out
  }

  async #plan(account: string): Promise<Plan> {
    const all = await this.#all<Subscription>('plan', `/accounts/${account}/subscriptions`)
    const plans = all.flatMap(({ state = '', current_period_end: end, rate_plan: plan }) => {
      const name = plan?.public_name ?? ''
      if (!/workers?.{0,3}paid/i.test(`${plan?.id} ${name}`)) return []
      const until = Date.parse(end ?? '') || 0
      const kind = STATES[state] ?? 'on'
      const over = kind === 'ends' && until < Date.now()
      return [{ name: name || 'Workers Paid', state: over ? ('over' as const) : kind, until }]
    })
    plans.sort((a, b) => PLANS.indexOf(a.state) - PLANS.indexOf(b.state))
    return plans[0] ?? { name: '', state: 'none', until: 0 }
  }

  /** Cloudflare also sells domains, and then it knows whether one renews by itself. */
  async #bought(account: string, domain: string) {
    const { result } = await this.#ask<{ expires_at?: string; auto_renew?: boolean }>(
      'zone',
      'GET',
      `/accounts/${account}/registrar/registrations/${encodeURIComponent(domain)}`,
    )
    const until = Date.parse(result?.expires_at ?? '')
    return until ? { until, seller: 'Cloudflare', renews: !!result?.auto_renew } : null
  }

  /** A key belongs to a person or to the whole account. */
  async #keyEnds(account: string) {
    for (const path of ['/user', `/accounts/${account}`]) {
      const { result } = await this.#ask<{ expires_on?: string }>(
        'zone',
        'GET',
        `${path}/tokens/verify`,
      ).catch((error: unknown) => {
        if (error instanceof Refusal && error.status) return { result: undefined }
        throw error
      })
      if (result) return Date.parse(result.expires_on ?? '') || 0
    }
    return null
  }

  async drop(address: string, to = '') {
    const zone = await this.zone(address.split('@')[1] ?? '')
    if (to) await this.#rest(zone, false, to)
    const rule = await this.#rule(zone, address)
    if (rule) await this.#ask('rules', 'DELETE', `/zones/${zone.id}/email/routing/rules/${rule.id}`)
  }

  /** Lets mail go out from a domain. */
  async sendFrom(domain: string) {
    const zone = await this.zone(domain)
    const at = `/zones/${zone.id}/email/sending/subdomains`
    const { result = [] } = await this.#ask<{ name: string }[]>('sending', 'GET', at)
    if (result.some((one) => same(one.name, domain))) return
    await this.#ask('sending', 'POST', at, { name: domain })
  }

  /** Hands over a finished mail. Cloudflare gives it an ID of its own. */
  async send(from: string, recipients: string[], raw: string) {
    const domain = from.split('@')[1] ?? ''
    const zone = await this.zone(domain)
    const path = `/accounts/${zone.account.id}/email/sending/send_raw`
    const { result } = await this.#ask<{
      message_id?: string
      permanent_bounces?: string[]
      suppressed_recipients?: string[]
    }>('sending', 'POST', path, { from, recipients, mime_message: raw }).catch((error: unknown) => {
      throw whyNot(error, domain)
    })
    const id = result?.message_id?.replace(/^<|>$/g, '') ?? ''
    return {
      id: id && `<${id}>`,
      rejected: [...(result?.permanent_bounces ?? []), ...(result?.suppressed_recipients ?? [])],
    }
  }
}

/** Nothing went out when it already failed at one of these. */
const NEVER =
  /^(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|UND_ERR_CONNECT_TIMEOUT)$/

/** Why Cloudflare didn’t take a mail, in plain words. */
function whyNot(error: unknown, domain: string) {
  if (!(error instanceof Refusal)) return error
  const { status, code, said, cause } = error
  if (code === UNPAID || /plan_restricted/.test(said))
    return new Refusal(
      'Cloudflare only sends to other people on its paid plan. Turn that on there, or pick another address next to “From”.',
      403,
      UNPAID,
    )
  if (code === 10204 || /sender_not_configured/.test(said))
    return new Refusal(
      `Cloudflare doesn’t send mail from ${domain} yet. Turn on Email Sending there first.`,
      403,
    )
  // It is still being set up, or too much went out today. Later it works.
  if (status === 409 || (status === 0 && !cause)) return Object.assign(error, { responseCode: 451 })
  const { code: why = '' } = (cause as { cause?: { code?: string } } | undefined)?.cause ?? {}
  return Object.assign(error, { begun: status === 0 && !NEVER.test(why) })
}
