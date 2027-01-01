import { SHOP } from '../shared/shop.ts'
import type { License } from '../shared/types.ts'

type Kept = {
  sealed: string
  shown: string
  since: number
  checked: number
  ended: boolean
  used?: number
  limit?: number
}

/** `seen` is the latest time the app was running, so setting the clock back doesn’t add days. */
type Trial = { start: number; seen: number }

type Secret = { key: string; activation: string }

type Answer = { status: number; data: Record<string, unknown> }

export type LicenseDeps = {
  api: string
  organization: string
  /** The part of the website that talks to Polar for us. */
  site?: string
  label: string
  read(): string
  write(value: string): void
  /** The same for the days to try it, which stay known after a key was there. */
  trial: { read(): string; write(value: string): void }
  encrypt(text: string): Promise<string>
  decrypt(text: string): Promise<string>
  changed(): void
}

const DAY = 86_400_000
const EVERY = 3 * DAY
export function createLicense(deps: LicenseDeps) {
  const trial = (): Trial | null => {
    try {
      const it = JSON.parse(deps.trial.read()) as Trial
      return it.start > 0 && it.seen >= it.start ? it : null
    } catch {
      return null
    }
  }
  const none = (now = Date.now()): License => {
    const it = trial()
    const ends = it ? it.start + SHOP.trial * DAY : 0
    return {
      state: !it ? 'none' : Math.max(now, it.seen) < ends ? 'trial' : 'over',
      needed: !!deps.organization,
      key: '',
      since: it?.start ?? 0,
      used: 0,
      limit: 0,
      ...(it && { ends }),
    }
  }
  const kept = (): Kept | null => {
    try {
      return JSON.parse(deps.read()) as Kept
    } catch {
      return null
    }
  }
  const keep = (next: Kept | null) => {
    deps.write(next ? JSON.stringify(next) : '')
    deps.changed()
  }

  async function ask(path: 'activate' | 'validate' | 'deactivate', body: object): Promise<Answer> {
    if (!deps.organization)
      throw new Error('Keys can’t be checked yet, because the shop isn’t connected.')
    let answer: Response
    try {
      answer = await fetch(`${deps.api}/v1/customer-portal/license-keys/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ ...body, organization_id: deps.organization }),
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      })
    } catch (cause) {
      throw new Error('The shop can’t be reached. Check your internet and try again.', { cause })
    }
    const data = (await answer.json().catch(() => ({}))) as Answer['data'] | null
    return { status: answer.status, data: data ?? {} }
  }

  const unknown = ({ status, data }: Answer) =>
    status === 404 && data['error'] === 'ResourceNotFound'
  const busy = () => new Error('The shop didn’t answer properly. Try again in a moment.')

  async function devices(secret: Secret): Promise<{ used?: number; limit?: number }> {
    if (!deps.site || !secret.activation) return {}
    try {
      const answer = await fetch(`${deps.site}/devices`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ key: secret.key, activation_id: secret.activation }),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      })
      const data = (await answer.json()) as { used?: unknown; limit?: unknown }
      const whole = (value: unknown) => (Number.isInteger(value) ? Number(value) : undefined)
      const used = whole(data.used)
      const limit = whole(data.limit)
      return answer.ok
        ? { ...(used === undefined ? {} : { used }), ...(limit === undefined ? {} : { limit }) }
        : {}
    } catch {
      return {}
    }
  }

  async function store(key: string, activation: string, display: unknown, limit: unknown) {
    const now = Date.now()
    keep({
      sealed: await deps.encrypt(JSON.stringify({ key, activation } satisfies Secret)),
      shown: typeof display === 'string' && display ? display.slice(0, 80) : `…${key.slice(-6)}`,
      since: now,
      checked: now,
      ended: false,
      ...(typeof limit === 'number' ? { limit } : {}),
      ...(await devices({ key, activation })),
    })
  }

  const info = (): License => {
    const it = kept()
    return it
      ? {
          state: it.ended ? 'ended' : 'active',
          needed: !!deps.organization,
          key: it.shown,
          since: it.since,
          used: it.used ?? 0,
          limit: it.limit ?? 0,
        }
      : none()
  }

  return {
    info,

    /** Everything works for a few days. That is possible once. */
    try(now = Date.now()): License {
      if (kept()) return info()
      if (trial()) throw new Error('You have tried Keni Mail on this computer already.')
      deps.trial.write(JSON.stringify({ start: now, seen: now } satisfies Trial))
      deps.changed()
      return none(now)
    },

    /** Remembers how late it is while somebody tries it. */
    look(now = Date.now()) {
      const it = trial()
      if (it && !kept() && now - it.seen > 10 * 60_000)
        deps.trial.write(JSON.stringify({ ...it, seen: now } satisfies Trial))
    },

    async activate(raw: string): Promise<License> {
      const key = raw.replace(/\s/g, '')
      if (key.length < 8 || key.length > 200)
        throw new Error('That doesn’t look like a license key.')
      const answer = await ask('activate', { key, label: deps.label })
      if (answer.status === 200 && typeof answer.data['id'] === 'string') {
        const license = answer.data['license_key'] as Record<string, unknown> | undefined
        await store(
          key,
          answer.data['id'],
          license?.['display_key'],
          license?.['limit_activations'],
        )
        return info()
      }
      if (unknown(answer)) throw new Error('This key doesn’t exist. Check it for typing mistakes.')
      if (answer.status === 422) throw new Error('That doesn’t look like a license key.')
      if (answer.status !== 403) throw busy()
      const other = await ask('validate', { key })
      if (unknown(other)) throw new Error('This key isn’t valid anymore.')
      if (other.status !== 200 || other.data['status'] !== 'granted') throw busy()
      const limit = other.data['limit_activations']
      if (typeof limit === 'number')
        throw new Error(
          limit === 1
            ? 'This key is already used on another device. Remove it there first.'
            : `This key is already used on ${limit} of ${limit} devices. Remove it from one first.`,
        )
      await store(key, '', other.data['display_key'], null)
      return info()
    },

    async remove(): Promise<License> {
      const it = kept()
      if (!it) return none()
      const secret = JSON.parse(await deps.decrypt(it.sealed)) as Secret
      if (secret.activation && !it.ended) {
        const answer = await ask('deactivate', {
          key: secret.key,
          activation_id: secret.activation,
        })
        if (answer.status !== 204 && !unknown(answer)) throw busy()
      }
      keep(null)
      return none()
    },

    async count() {
      const it = kept()
      if (!it || it.ended || !deps.site) return
      const found = await devices(JSON.parse(await deps.decrypt(it.sealed)) as Secret)
      const fresh =
        (found.used !== undefined && found.used !== it.used) ||
        (found.limit !== undefined && found.limit !== it.limit)
      if (fresh) keep({ ...it, ...found })
    },

    /** Asks the website for a checkout that adds computers to this key. Gives back its address. */
    async more(count: number): Promise<string> {
      const it = kept()
      if (!it || it.ended || !deps.site)
        throw new Error('There is no license on this computer yet.')
      const { key, activation } = JSON.parse(await deps.decrypt(it.sealed)) as Secret
      let answer: Response
      try {
        answer = await fetch(`${deps.site}/computers`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ key, activation_id: activation, count }),
          redirect: 'error',
          signal: AbortSignal.timeout(20_000),
        })
      } catch (cause) {
        throw new Error('The shop can’t be reached. Check your internet and try again.', { cause })
      }
      const data = (await answer.json().catch(() => ({}))) as { url?: unknown }
      const url = typeof data.url === 'string' ? data.url : ''
      if (!answer.ok || !/^https:\/\/([a-z-]+\.)?polar\.sh\//.test(url)) throw busy()
      return url
    },

    async check(now = Date.now()) {
      const it = kept()
      if (!it || !deps.organization || now - it.checked < EVERY) return
      try {
        const { key, activation } = JSON.parse(await deps.decrypt(it.sealed)) as Secret
        const answer = await ask('validate', {
          key,
          ...(activation ? { activation_id: activation } : {}),
        })
        const good = answer.status === 200 && answer.data['status'] === 'granted'
        if (!good && !unknown(answer)) return
        const limit = answer.data['limit_activations']
        keep({
          ...it,
          checked: now,
          ended: !good,
          ...(typeof limit === 'number' ? { limit } : {}),
          ...(good ? await devices({ key, activation }) : {}),
        })
      } catch {}
    },
  }
}
