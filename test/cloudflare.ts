import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'

type Rule = {
  id: string
  enabled: boolean
  matchers: { type: string; field: string; value: string }[]
  actions: { type: string; value: string[] }[]
}

export const KEY = 'cfut_test-0123456789abcdef-0123456789'

/** As much of Cloudflare as Keni Mail uses. */
export async function startCloudflare({
  domain = 'shop.example',
  mx = false,
  may = true,
  /** On the free plan mail only goes to people who said yes there. */
  only = '',
  /** How long a pass lasts, in seconds. */
  lasts = 3600,
} = {}) {
  const state = {
    routing: false,
    rules: [] as Rule[],
    goals: [] as { id: string; email: string; verified: string | null }[],
    sending: [] as { id: string; name: string }[],
    sent: [] as { from: string; recipients: string[]; mime_message: string }[],
    clients: [] as Record<string, any>[],
    asked: [] as string[],
    /** The sign-ins: which code goes with which question, and the passes that count. */
    codes: new Map<string, string>(),
    passes: new Set<string>(),
    refresh: '',
    signedOut: false,
    /** What the key isn’t allowed to do, as a part of the address. */
    deny: '',
    /** Which part of it breaks off without an answer. */
    down: '',
    zone: 'active',
    records: 'ready',
    /** What happens with mail to every other name. */
    rest: { enabled: false, actions: [{ type: 'drop' }] } as Pick<Rule, 'enabled'> & {
      actions: { type: string; value?: string[] }[]
    },
    /** The plans of the account, or null when the key may not see them. */
    plans: null as { state: string; current_period_end: string; rate_plan: object }[] | null,
    sold: null as { expires_at: string; auto_renew: boolean } | null,
    keyEnds: '',
    /** What the registry of the domain says. */
    ends: '',
    /** The databases, storages and programs in the account. */
    bases: [] as { uuid: string; name: string; db: DatabaseSync }[],
    spaces: [] as { id: string; title: string; all: Map<string, Buffer> }[],
    programs: new Map<string, { text: string; bindings: Record<string, string>[] }>(),
    /** New mail can’t be read right after it came. */
    slow: false,
  }
  let next = 1
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk as Buffer)
    const data = Buffer.concat(chunks)
    const type = request.headers['content-type'] ?? ''
    const text = /json|urlencoded/.test(type) ? data.toString() : ''
    const url = new URL(request.url ?? '', 'http://x')
    const path = url.pathname
    const say = (status: number, body: object) => {
      response.writeHead(status, { 'content-type': 'application/json' })
      response.end(JSON.stringify(body))
    }
    const ok = (result: unknown) =>
      say(200, { success: true, errors: [], result, result_info: { total_pages: 1 } })
    const no = (status: number, code: number, message: string) =>
      say(status, { success: false, errors: [{ code, message }], result: null })
    state.asked.push(`${request.method} ${path}`)
    if (state.down && path.includes(state.down)) return void request.socket.destroy()
    if (path === '/names')
      return say(200, {
        services: [[[domain.split('.').at(-1)], [`http://${request.headers.host}/registry/`]]],
      })
    if (path === `/registry/domain/${domain}`)
      return say(200, {
        events: state.ends ? [{ eventAction: 'expiration', eventDate: state.ends }] : [],
        entities: [
          { roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Names, Inc.']]] },
        ],
      })
    if (path === '/door/auth') {
      const back = new URL(url.searchParams.get('redirect_uri') ?? '')
      const code = `code-${next++}`
      state.codes.set(code, url.searchParams.get('code_challenge') ?? '')
      back.searchParams.set('code', code)
      back.searchParams.set('state', url.searchParams.get('state') ?? '')
      response.writeHead(302, { location: String(back) })
      return void response.end()
    }
    if (path === '/door/token') {
      const form = Object.fromEntries(new URLSearchParams(text))
      const wants = createHash('sha256')
        .update(form.code_verifier ?? '')
        .digest('base64url')
      const good =
        form.client_id === 'keni-client' &&
        (form.grant_type === 'refresh_token'
          ? form.refresh_token === state.refresh && !state.signedOut
          : state.codes.get(form.code ?? '') === wants)
      if (!good) return say(400, { error: 'invalid_grant', error_description: 'No' })
      state.codes.delete(form.code ?? '')
      const pass = `pass-${next++}`
      state.passes.add(pass)
      // Each of these only works once.
      state.refresh = `refresh-${next++}`
      return say(200, { access_token: pass, refresh_token: state.refresh, expires_in: lasts })
    }
    if (path === '/door/revoke') {
      state.passes.clear()
      return say(200, {})
    }
    const shown = request.headers.authorization?.replace('Bearer ', '') ?? ''
    if (shown !== KEY && !state.passes.has(shown)) return no(401, 1000, 'Invalid API Token')
    if (state.deny && path.includes(state.deny)) return no(403, 10000, 'Authentication error')
    const body = text ? (JSON.parse(text) as any) : {}
    if (path === '/accounts/a1/d1/database') {
      const named = state.bases.filter((one) => one.name === url.searchParams.get('name'))
      if (request.method === 'GET') return ok(named.map(({ uuid, name }) => ({ uuid, name })))
      const base = {
        uuid: `d${next++}`,
        name: body.name as string,
        db: new DatabaseSync(':memory:'),
      }
      state.bases.push(base)
      return ok({ uuid: base.uuid, name: base.name })
    }
    const [, uuid] = /^\/accounts\/a1\/d1\/database\/(\w+)\/query$/.exec(path) ?? []
    if (uuid) {
      const db = state.bases.find((one) => one.uuid === uuid)!.db
      try {
        if (!body.params) return (db.exec(body.sql), ok([{ results: [], success: true }]))
        if (body.params.length > 100) return no(400, 7500, 'too many SQL variables')
        return ok([{ results: db.prepare(body.sql).all(...body.params), success: true }])
      } catch (error) {
        return no(400, 7500, (error as Error).message)
      }
    }
    if (path === '/accounts/a1/storage/kv/namespaces') {
      if (request.method === 'GET')
        return say(200, {
          success: true,
          result: state.spaces.map(({ id, title }) => ({ id, title })),
          result_info: { page: 1, per_page: 50, total_count: state.spaces.length },
        })
      const space = {
        id: `k${next++}`,
        title: body.title as string,
        all: new Map<string, Buffer>(),
      }
      state.spaces.push(space)
      return ok({ id: space.id, title: space.title })
    }
    const [, space, what] =
      /^\/accounts\/a1\/storage\/kv\/namespaces\/(\w+)\/(.+)$/.exec(path) ?? []
    if (space && what) {
      const { all } = state.spaces.find((one) => one.id === space)!
      if (what === 'bulk/delete')
        return ((body as string[]).forEach((one) => all.delete(one)), ok({}))
      const name = what.replace('values/', '')
      if (request.method === 'PUT') return (all.set(name, data), ok({}))
      const value = state.slow ? undefined : all.get(name)
      if (!value) return no(404, 10009, "get: 'key not found'")
      response.writeHead(200, { 'content-type': 'application/octet-stream' })
      return void response.end(value)
    }
    const [, script, rest] =
      /^\/accounts\/a1\/workers\/scripts\/([\w-]+)(\/settings)?$/.exec(path) ?? []
    if (script) {
      const there = state.programs.get(script)
      if (rest)
        return there
          ? ok({ bindings: there.bindings })
          : no(404, 10007, 'This Worker does not exist')
      const form = await new Response(new Uint8Array(data), {
        headers: { 'content-type': type },
      }).formData()
      const part = async (key: string) => (await (form.get(key) as Blob).text()) as string
      const { bindings, main_module: main } = JSON.parse(await part('metadata'))
      state.programs.set(script, { text: await part(main), bindings })
      return ok({ id: script })
    }
    if (path === '/user/tokens/verify')
      return ok({ id: 't1', status: 'active', ...(state.keyEnds && { expires_on: state.keyEnds }) })
    if (path === '/accounts/a1/subscriptions')
      return state.plans ? ok(state.plans) : no(403, 10000, 'Authentication error')
    if (path === `/accounts/a1/registrar/registrations/${domain}`)
      return state.sold ? ok(state.sold) : no(403, 10000, 'Authentication error')
    if (path === '/zones/z1/email/routing/rules/catch_all') {
      if (request.method === 'PUT') state.rest = body
      return ok(state.rest)
    }
    if (path === '/accounts') return ok([{ id: 'a1', name: 'Shop' }])
    if (path === '/oauth/scopes')
      return ok(
        [
          ['zone.read', 'Zone Read'],
          ['zone-settings.read', 'Zone Settings Read'],
          ['zone-settings.write', 'Zone Settings Write'],
          ['email-routing-rule.write', 'Email Routing Rules Write'],
          ['email-routing-address.write', 'Email Routing Addresses Write'],
          ['email-sending.write', 'Email Sending Write'],
          ['billing.read', 'Billing Read'],
          ['billing.write', 'Billing Write'],
          ['registrar-domains.read', 'Registrar Domains Read'],
          ['dns.write', 'DNS Write'],
        ].map(([id, name]) => ({ id, name, category: 'x', scopes: [] })),
      )
    if (path === '/accounts/a1/oauth_clients/made-client' && request.method === 'PATCH') {
      Object.assign(state.clients[0] ?? {}, body)
      return ok({ client_id: 'made-client' })
    }
    if (path === '/accounts/a1/oauth_clients') {
      state.clients.push(body)
      return ok({ client_id: 'made-client' })
    }
    if (path === '/accounts/a1/email/sending/send_raw') {
      if (only && body.recipients.some((one: string) => one !== only))
        return no(403, 10208, 'email.sending.error.recipient_plan_restricted')
      state.sent.push(body)
      return ok({ message_id: `cf-${next++}@${domain}`, delivered: body.recipients })
    }
    if (path === '/zones')
      return ok(
        url.searchParams.get('name') === domain
          ? [{ id: 'z1', name: domain, status: state.zone, account: { id: 'a1' } }]
          : [],
      )
    if (path === '/zones/z1/email/routing')
      return ok({ enabled: state.routing, status: state.routing ? state.records : 'unconfigured' })
    if (path === '/zones/z1/email/routing/dns') {
      if (mx) return no(400, 2008, 'Non-Cloudflare MX records exist')
      state.routing = true
      state.records = 'ready'
      return ok({ enabled: true, status: 'ready' })
    }
    if (path === '/accounts/a1/email/routing/addresses') {
      if (request.method === 'GET')
        return ok(
          state.goals.filter(
            (one) => !!one.verified === (url.searchParams.get('verified') !== 'false'),
          ),
        )
      const goal = { id: `g${next++}`, email: body.email as string, verified: null }
      state.goals.push(goal)
      return ok(goal)
    }
    if (path === '/zones/z1/email/routing/rules') {
      if (request.method === 'GET') return ok(state.rules)
      const [action] = body.actions
      const goal = state.goals.find((one) => one.email === action.value[0])
      if (action.type === 'worker' ? !state.programs.has(action.value[0]) : !goal?.verified)
        return no(400, 2054, 'Destination address is not verified')
      const rule = { ...body, id: `r${next++}` } as Rule
      state.rules.push(rule)
      return ok(rule)
    }
    const [, id] = /^\/zones\/z1\/email\/routing\/rules\/(\w+)$/.exec(path) ?? []
    if (id && request.method === 'DELETE') {
      state.rules = state.rules.filter((one) => one.id !== id)
      return ok({})
    }
    if (id) {
      state.rules = state.rules.map((one) => (one.id === id ? { ...body, id } : one))
      return ok({})
    }
    if (path === '/zones/z1/email/sending/subdomains') {
      if (request.method === 'GET') return ok(state.sending)
      if (!may) return no(400, 10007, 'Email Sending is not available')
      state.sending.push({ id: `s${next++}`, name: body.name as string })
      return ok({})
    }
    no(404, 7003, `Could not route to ${path}`)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const at = server.address()
  return {
    state,
    base: `http://127.0.0.1:${typeof at === 'object' && at ? at.port : 0}`,
    /** The click in the mail that Cloudflare sends. */
    confirm: () => state.goals.forEach((one) => (one.verified ??= new Date().toISOString())),
    /** A mail comes in from outside. It runs the program that the app has put there. */
    async arrive(to: string, raw: string) {
      const rule = state.rules.find((one) => one.enabled && one.matchers[0]?.value === to)
      const [action] = rule?.actions ?? []
      if (action?.type !== 'worker') return false
      const { text, bindings } = state.programs.get(action.value[0]!)!
      const code = `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`
      const { default: program } = await import(code)
      const env = Object.fromEntries(
        bindings.map((one) => {
          const all = state.spaces.find(({ id }) => id === one.namespace_id)?.all
          const db = state.bases.find(({ uuid }) => uuid === one.id)?.db
          const space = {
            put: async (key: string, value: ReadableStream) =>
              void all!.set(key, Buffer.from(await new Response(value).arrayBuffer())),
            delete: async (key: string) => void all!.delete(key),
          }
          const base = {
            prepare: (sql: string) => ({
              bind: (...values: (string | number)[]) => ({
                run: async () => void db!.prepare(sql).run(...values),
              }),
            }),
          }
          return [one.name, one.type === 'd1' ? base : space]
        }),
      )
      const bytes = Buffer.from(raw, 'latin1')
      await program.email({ to, raw: new Blob([bytes]).stream(), rawSize: bytes.length }, env)
      return true
    },
    async stop() {
      server.closeAllConnections()
      await new Promise((done) => server.close(done))
    },
  }
}
