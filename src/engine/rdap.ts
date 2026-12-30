/** Which registry looks after which ending. The list is public and changes rarely. */
const LIST = 'https://data.iana.org/rdap/dns.json'

const lists = new Map<string, Promise<Map<string, string>>>()

async function read(url: string) {
  const answer = await fetch(url, {
    headers: { accept: 'application/rdap+json, application/json', 'user-agent': 'KeniMail/1.0' },
    signal: AbortSignal.timeout(15_000),
  })
  if (answer.status === 404) return null
  if (!answer.ok) throw new Error(`The registry answered ${answer.status}.`)
  return (await answer.json()) as Record<string, unknown>
}

function registries(list: string) {
  const known = lists.get(list)
  if (known) return known
  const job = read(list).then((data) => {
    const out = new Map<string, string>()
    for (const [endings, urls] of (data?.services ?? []) as [string[], string[]][]) {
      const url = urls.find((one) => one.startsWith('https:') || list !== LIST)
      if (url) for (const ending of endings) out.set(ending.toLowerCase(), url)
    }
    return out
  })
  lists.set(list, job)
  job.catch(() => lists.delete(list))
  return job
}

/**
 * When a domain runs out and who sold it, from its public registry. Only the domain is sent.
 * It is null when that registry doesn’t say, like the one for .de.
 */
export async function domainEnds(domain: string, list = LIST) {
  const all = await registries(list)
  const parts = domain.toLowerCase().split('.')
  const url = parts.map((_, at) => all.get(parts.slice(at + 1).join('.'))).find(Boolean)
  if (!url) return null
  const data = await read(`${url.replace(/\/?$/, '/')}domain/${encodeURIComponent(domain)}`)
  const events = (data?.events ?? []) as { eventAction?: string; eventDate?: string }[]
  const until = Date.parse(events.find((one) => one.eventAction === 'expiration')?.eventDate ?? '')
  if (!until) return null
  const people = (data?.entities ?? []) as { roles?: string[]; vcardArray?: unknown[] }[]
  const card = people.find((one) => one.roles?.includes('registrar'))?.vcardArray?.[1]
  const name = (Array.isArray(card) ? card : []).find((one: unknown[]) => one[0] === 'fn')?.[3]
  const seller = typeof name === 'string' ? name.replace(/,? (inc|llc|ltd|gmbh)\.?$/i, '') : ''
  return { until, seller: seller.slice(0, 60) }
}
