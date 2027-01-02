import { randomBytes } from 'node:crypto'
import { APP } from '../shared/cloudflare-app.ts'
import { HOME, isLocal } from '../shared/cloudflare.ts'
import { ADDRESS } from '../shared/draft.ts'
import { warningsOf, type Facts } from '../shared/health.ts'
import type { AddressPatch, Alias, EngineEvent, Made, NewAddress } from '../shared/types.ts'
import { Cloudflare, Refusal, UNPAID, type House } from './cloudflare.ts'
import { ownAddresses, type AccountRow, type Store } from './db.ts'
import { post, visit } from './oauth.ts'
import { domainEnds } from './rdap.ts'

/** For each domain: a key, or which sign-in it belongs to. All of it is encrypted. */
const KEY = 'cloudflare-'
const LOGIN = 'cloudflare:login:'
const LIST = 'cloudflare:waiting'
/** What was found out about each address, which warnings were shown, and which are put away. */
const FACTS = 'cloudflare:facts'
const TOLD = 'cloudflare:told'
/** Where the mailboxes are, for each domain. */
const HOMES = 'cloudflare:homes'
const HUSHED = 'cloudflare:hushed'
const DOOR = 'https://dash.cloudflare.com/oauth2'
/** People click the link in the mail right away or much later. */
const SOON = 10 * 60_000
const HOUR = 3_600_000
const DAY = 24 * HOUR
const LONG = 3 * DAY

/** With `moves` the address is there already and leaves that account. */
type Waiting = NewAddress & { since: number; moves?: number }
type Login = { access: string; refresh: string; expires: number }
/** Another Cloudflare than the real one, for tests. */
export type CloudPlace = {
  base: string
  pause?: number
  door?: string
  app?: { client: string; scope: string }
  /** The list of registries. */
  names?: string
  /** When it first looks how the addresses are doing. */
  first?: number
  /** How long it waits between two mails it gets. */
  gap?: number
}

const domainOf = (address: string) => address.split('@')[1] ?? ''
const NO_ROOM = 'A mailbox at Cloudflare only holds its own mail. Pick another account.'
const textOf = (error: unknown) => (error instanceof Error ? error.message : 'Try again later.')

/** Addresses that Keni Mail makes at Cloudflare. Their mail goes to an account that is there. */
export function createAddresses({
  store,
  encrypt,
  decrypt,
  emit,
  openExternal,
  place,
}: {
  store: Store
  encrypt(text: string): Promise<string>
  decrypt(text: string): Promise<string>
  emit(event: EngineEvent): void
  openExternal(url: string): void
  place?: CloudPlace | undefined
}) {
  const { pause = 10_000, door = DOOR, app = APP, names, first = 20_000 } = place ?? {}
  let timer: NodeJS.Timeout | undefined
  let round: NodeJS.Timeout | undefined
  let closed = false
  let looking = false

  const renewing = new Map<string, Promise<string>>()
  const keepLogin = async (id: string, data: Record<string, string | number>, old = '') => {
    const login: Login = {
      access: String(data.access_token),
      refresh: String(data.refresh_token ?? old),
      expires: Date.now() + Number(data.expires_in ?? 3600) * 1000,
    }
    store.setSecret(LOGIN + id, await encrypt(JSON.stringify(login)))
    return login.access
  }

  /** The pass of a sign-in only lasts a while. Everyone who needs a new one waits for the same. */
  async function pass(id: string): Promise<string> {
    const busy = renewing.get(id)
    if (busy) return busy
    const kept = store.note(LOGIN + id)
    if (!kept) throw new Refusal('You’re not signed in at Cloudflare anymore.', 401)
    const { access, refresh, expires } = JSON.parse(await decrypt(kept)) as Login
    if (expires > Date.now() + 60_000) return access
    if (closed) throw new Refusal('Keni Mail is closing.', 0)
    // Each one only works once, and somebody else was faster.
    if (store.note(LOGIN + id) !== kept) return pass(id)
    const again = async () => {
      const form = { client_id: app.client, grant_type: 'refresh_token', refresh_token: refresh }
      const data = await post(`${door}/token`, form).catch(
        (error: Error & { expired?: boolean }) => {
          throw error.expired
            ? new Refusal('Cloudflare signed Keni Mail out. Connect it again.', 401)
            : new Refusal('Cloudflare can’t be reached. Check your internet.', 0, 0, error)
        },
      )
      return keepLogin(id, data, refresh)
    }
    const job = renewing.get(id) ?? again().finally(() => renewing.delete(id))
    renewing.set(id, job)
    return job
  }

  const open = (kept: string) =>
    new Cloudflare(async () => {
      const key = await decrypt(kept)
      return key.startsWith(LOGIN) ? pass(key.slice(LOGIN.length)) : key
    }, place?.base)
  const need = (domain: string) => {
    const kept = store.note(KEY + domain)
    if (!kept) throw new Error(`Connect Cloudflare for ${domain} first.`)
    return open(kept)
  }

  const waiting = () => JSON.parse(store.note(LIST) || '[]') as Waiting[]
  const keep = (list: Waiting[]) => store.setSecret(LIST, list.length ? JSON.stringify(list) : '')

  const read = <T>(key: string, none: T) => JSON.parse(store.note(key) || JSON.stringify(none)) as T
  const factsOf = (address: string): Facts | undefined =>
    read<Record<string, Facts>>(FACTS, {})[address]
  const learn = (address: string, patch: Partial<Facts> | null) => {
    const all = read<Record<string, Facts>>(FACTS, {})
    if (patch) all[address] = { checked: 0, signin: false, ...all[address], ...patch }
    else delete all[address]
    store.setNote(FACTS, JSON.stringify(all))
  }
  const made = () =>
    store
      .accounts()
      .flatMap((row) => row.aliases.filter((one) => one.by).map((alias) => ({ row, alias })))

  const rowOf = (accountId: number) => {
    const row = store.account(accountId)
    if (!row) throw new Error('This account is gone.')
    return row
  }

  /** Keys and sign-ins that no address needs anymore don’t stay around. */
  async function tidy() {
    const used = new Set(
      [...made().map((one) => one.alias), ...waiting()].map((one) => domainOf(one.address)),
    )
    for (const one of store.accounts())
      if (one.provider === 'cloudflare') used.add(domainOf(one.email))
    for (const { key } of store.notes(KEY)) if (!used.has(key)) store.setSecret(KEY + key, '')
    await leave()
  }

  async function leave() {
    const kept = await Promise.all(
      store.notes(KEY).map(({ value }) => decrypt(value).catch(() => '')),
    )
    for (const { key, value } of store.notes(LOGIN)) {
      if (kept.includes(LOGIN + key)) continue
      const { refresh } = JSON.parse(await decrypt(value).catch(() => '{}')) as Partial<Login>
      if (closed) return
      store.setSecret(LOGIN + key, '')
      // Signing out there could also end another sign-in of the same person.
      if (refresh && !store.notes(LOGIN).length)
        void post(`${door}/revoke`, { client_id: app.client, token: refresh }).catch(() => {})
    }
  }

  const setAliases = (row: AccountRow, aliases: Alias[]) => {
    store.updateAccount(row.id, { aliases })
    emit({ type: 'accounts' })
    emit({ type: 'changed', accountId: row.id })
  }

  /** The address is there, so the account knows it from now on. */
  async function finish({ address, name = '', accountId, send }: NewAddress) {
    const row = rowOf(accountId)
    let note = ''
    if (send)
      note = await need(domainOf(address))
        .sendFrom(domainOf(address))
        .then(
          () => '',
          (error) => `You can’t send from it yet. ${textOf(error)}`,
        )
    const by = send && !note ? 'cloudflare' : 'nobody'
    setAliases(row, [
      ...row.aliases.filter((one) => one.address !== address),
      { name: name.trim() === row.name ? '' : name.trim(), address, by },
    ])
    soon(address)
    return note
  }

  /** Its mail lands in another account from now on, so the address belongs there. */
  function moved(address: string, from: number, to: number) {
    const old = rowOf(from)
    const alias = old.aliases.find((one) => one.address === address)
    if (alias && from !== to) {
      setAliases(
        old,
        old.aliases.filter((one) => one !== alias),
      )
      setAliases(rowOf(to), [...rowOf(to).aliases, alias])
    }
    soon(address)
  }

  const aliasOf = (row: AccountRow, address: string) => {
    const alias = row.aliases.find((one) => one.address === address && one.by)
    if (!alias) throw new Error(`${address} isn’t there anymore.`)
    return alias
  }

  /** Sets it up at Cloudflare the way it should be, wherever its mail went before. */
  async function setUp(accountId: number, address: string, to: number, from: string) {
    const alias = aliasOf(rowOf(accountId), address)
    const goal = rowOf(to)
    if (goal.provider === 'resend') throw new Error('Pick an account that isn’t from Resend.')
    if (goal.provider === 'cloudflare') throw new Error(NO_ROOM)
    const state = await need(domainOf(address)).make(address, goal.email, {
      from,
      on: !alias.off,
      all: !!alias.all && !alias.off,
    })
    const rest = waiting().filter((one) => one.address !== address)
    if (state === 'ready') {
      keep(rest)
      moved(address, accountId, to)
    } else {
      keep([...rest, { address, accountId: to, send: false, since: Date.now(), moves: accountId }])
      emit({ type: 'accounts' })
      schedule()
    }
    return { state, note: '' }
  }

  const warnings = (alias: Alias) => {
    const facts = factsOf(alias.address)
    const hushed = read<Record<string, number>>(HUSHED, {})
    return facts
      ? warningsOf(alias, facts).map((one) =>
          (hushed[one.id] ?? 0) > Date.now() ? { ...one, hushed: true } : one,
        )
      : []
  }

  /** Every warning is said once, also when nobody looks at the app. */
  function tell() {
    const told = read<string[]>(TOLD, [])
    const now = made().flatMap(({ row, alias }) =>
      warnings(alias).map((warning) => ({ row, warning })),
    )
    // The same problem of a domain or a plan can hit more than one address.
    const said = new Set<string>()
    for (const { row, warning } of now) {
      if (told.includes(warning.id) || warning.hushed || said.has(warning.title)) continue
      said.add(warning.title)
      emit({
        type: 'notify',
        accountId: row.id,
        threadId: '',
        title: warning.title,
        body: warning.text,
        snippet: '',
        logo: '',
        quiet: false,
        own: store.settings().banners === 'own',
      })
    }
    const ids = now.map((one) => one.warning.id)
    if (JSON.stringify(ids) !== JSON.stringify(told)) store.setNote(TOLD, JSON.stringify(ids))
  }

  /** Asks how the addresses are doing. Without internet the last answer stays. */
  async function checkup(only = '') {
    for (const { row, alias } of made()) {
      if (closed) return
      const { address } = alias
      const domain = domainOf(address)
      const old = factsOf(address)
      if (only ? address !== only : Date.now() - (old?.checked ?? 0) < DAY / 2) continue
      const kept = store.note(KEY + domain)
      const signin = !!kept && (await decrypt(kept).catch(() => '')).startsWith(LOGIN)
      const next: Partial<Facts> = { signin, lost: false }
      if (closed) return
      try {
        const { plan, domain: sold, ...rest } = await need(domain).check(address, row.email, signin)
        Object.assign(next, { rule: undefined, goes: undefined, keyEnds: undefined }, rest)
        if (plan === null) next.plan = undefined
        else if (plan) next.plan = plan
        if (plan?.state === 'on') next.refused = false
        if (sold) next.domain = { ...sold, read: Date.now() }
      } catch (error) {
        if (error instanceof Refusal && !error.status) continue
        next.lost = true
      }
      if (closed) return
      if (!next.domain && Date.now() - (old?.domain?.read ?? 0) > DAY * 0.8) {
        const ends = await domainEnds(domain, names).catch(() => undefined)
        if (ends) next.domain = { ...ends, read: Date.now() }
      }
      if (closed) return
      learn(address, { ...next, checked: Date.now() })
      emit({ type: 'accounts' })
    }
    if (closed) return
    const there = made().map((one) => one.alias.address)
    for (const address of Object.keys(read<Record<string, Facts>>(FACTS, {})))
      if (!there.includes(address)) learn(address, null)
    tell()
  }

  const soon = (address: string) => void checkup(address).catch(() => {})
  /** A new key or sign-in counts for every address of the domain. */
  const again = (domain: string) => {
    for (const { alias } of made()) if (domainOf(alias.address) === domain) soon(alias.address)
  }

  const rounds = (wait: number) => {
    clearTimeout(round)
    if (closed) return
    round = setTimeout(() => {
      void checkup()
        .catch(() => {})
        .finally(() => rounds(HOUR))
    }, wait)
    round.unref()
  }

  function schedule() {
    clearTimeout(timer)
    if (closed) return
    const list = waiting()
    if (!list.length) return
    const fresh = list.some((one) => Date.now() - one.since < SOON)
    timer = setTimeout(() => void look(), fresh ? pause : 5 * 60_000)
    timer.unref()
  }

  /** Looks whether the user has said yes in the mail from Cloudflare. */
  async function look() {
    if (looking || closed) return
    looking = true
    for (const one of waiting()) {
      const row = store.account(one.accountId)
      const late = Date.now() - one.since > LONG
      let done = !row || late
      if (row && !late)
        try {
          const before = one.moves ? store.account(one.moves) : null
          const alias = before?.aliases.find((it) => it.address === one.address)
          const state = await need(domainOf(one.address)).make(
            one.address,
            row.email,
            alias
              ? {
                  from: before?.email ?? '',
                  on: !alias.off,
                  all: !!alias.all && !alias.off,
                }
              : {},
          )
          if (closed) return
          if (state === 'ready' && one.moves) {
            done = true
            moved(one.address, one.moves, one.accountId)
            emit({
              type: 'did',
              text: `Mail to ${one.address} lands in ${row.email} now`,
              undo: 0,
              draftId: '',
              wait: 0,
            })
          } else if (state === 'ready') {
            done = true
            const note = await finish(one)
            emit({
              type: 'did',
              text: note ? `${one.address} is ready. ${note}` : `${one.address} is ready`,
              undo: 0,
              draftId: '',
              wait: 0,
            })
          }
        } catch (error) {
          if (closed) return
          // Without internet it simply tries again.
          done = !(error instanceof Refusal && error.status === 0)
          if (done)
            emit({
              type: 'did',
              text: `${one.address} couldn’t be ${one.moves ? 'moved' : 'made'}. ${textOf(error)}`,
              undo: 0,
              draftId: '',
              wait: 0,
            })
        }
      if (done) {
        keep(waiting().filter((it) => it.address !== one.address))
        emit({ type: 'accounts' })
      }
    }
    looking = false
    schedule()
  }

  schedule()
  rounds(first)

  return {
    waiting: (accountId: number) =>
      waiting()
        .filter((one) => one.accountId === accountId && !one.moves)
        .map((one) => one.address),
    /** What the app shows about an address besides what is kept with it. */
    about(alias: Alias): Pick<Alias, 'moving' | 'health'> {
      const facts = factsOf(alias.address)
      const move = waiting().find((one) => one.moves && one.address === alias.address)
      const moving = move && store.account(move.accountId)?.email
      return {
        ...(moving ? { moving } : {}),
        ...(facts
          ? {
              health: {
                ...facts,
                warnings: warnings(alias),
                asks: !!app.client && /billing/.test(app.scope),
              },
            }
          : {}),
      }
    },
    check: checkup,
    hush(id: string) {
      const all = Object.entries(read<Record<string, number>>(HUSHED, {})).filter(
        ([, until]) => until > Date.now(),
      )
      store.setNote(
        HUSHED,
        JSON.stringify(Object.fromEntries([...all, [id, Date.now() + 7 * DAY]])),
      )
      emit({ type: 'accounts' })
    },
    async tune(accountId: number, address: string, patch: AddressPatch) {
      const row = rowOf(accountId)
      const alias = aliasOf(row, address)
      const next = { ...alias, ...patch }
      const domain = domainOf(address)
      if (patch.off !== undefined && patch.off !== !!alias.off)
        await need(domain).make(address, row.email, { on: !patch.off, all: !!alias.all })
      if (patch.all !== undefined && patch.all !== !!alias.all && !next.off)
        await need(domain).rest(domain, patch.all, row.email)
      if (!next.signature?.trim()) delete next.signature
      if (!next.off) delete next.off
      if (!next.all) delete next.all
      next.name = next.name.trim() === row.name ? '' : next.name.trim()
      // Only one address can have the rest of a domain.
      if (patch.all)
        for (const one of made())
          if (
            one.alias.all &&
            one.alias.address !== address &&
            domainOf(one.alias.address) === domain
          )
            setAliases(
              one.row,
              rowOf(one.row.id).aliases.map((it) =>
                it.address === one.alias.address ? { ...it, all: false } : it,
              ),
            )
      setAliases(
        row,
        rowOf(accountId).aliases.map((one) => (one.address === address ? next : one)),
      )
      if (patch.off !== undefined) soon(address)
    },
    move: (accountId: number, address: string, to: number) =>
      setUp(accountId, address, to, rowOf(accountId).email),
    /** The user asked for it, so what somebody changed there doesn’t count. */
    repair: (accountId: number, address: string) =>
      setUp(accountId, address, accountId, factsOf(address)?.goes ?? rowOf(accountId).email),
    /** Uses a key or sign-in that is there already, if it can see the domain too. */
    async known(domain: string) {
      const connect = !!app.client
      const all = store.notes(KEY).sort((a) => (a.key === domain ? -1 : 1))
      for (const { key, value } of all) {
        // Without internet the one for this domain is as good as it was.
        const seen = await open(value)
          .zone(domain)
          .catch((error: unknown) => key === domain && error instanceof Refusal && !error.status)
        if (!seen) continue
        store.setSecret(KEY + domain, value)
        return { known: true, connect }
      }
      return { known: false, connect }
    },
    async saveKey(domain: string, text: string) {
      const key = text.trim()
      if (!/^[\w.-]{20,400}$/.test(key)) throw new Error('This doesn’t look like a key.')
      const kept = await encrypt(key)
      await open(kept).zone(domain)
      store.setSecret(KEY + domain, kept)
      again(domain)
    },
    /** Signs in at Cloudflare in the browser, so nobody has to make a key. */
    async connect(domain: string) {
      if (!app.client) throw new Error('This version of Keni Mail needs a key.')
      const query = { client_id: app.client, scope: app.scope }
      const { code, redirect, verifier } = await visit(
        { authorize: `${door}/auth`, ...HOME, query },
        openExternal,
      )
      const data = await post(`${door}/token`, {
        client_id: app.client,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirect,
        code_verifier: verifier,
      })
      const id = randomBytes(6).toString('hex')
      await keepLogin(id, data)
      const kept = await encrypt(LOGIN + id)
      try {
        await open(kept).zone(domain)
      } catch (error) {
        await tidy()
        throw error instanceof Refusal && error.status === 404
          ? new Error(
              `${domain} isn’t in that Cloudflare account. Connect again and pick the right one.`,
            )
          : error
      }
      store.setSecret(KEY + domain, kept)
      // The sign-in it had before isn’t needed anymore.
      await leave()
      again(domain)
    },
    async make({ address: raw, name = '', accountId, send }: NewAddress): Promise<Made> {
      const address = raw.trim().toLowerCase()
      if (!isLocal(address.split('@')[0] ?? '') || !ADDRESS.test(address))
        throw new Error('Use letters, numbers, dots and dashes before the @.')
      const row = rowOf(accountId)
      if (row.provider === 'resend') throw new Error('Pick an account that isn’t from Resend.')
      if (row.provider === 'cloudflare') throw new Error(NO_ROOM)
      if (store.accounts().some((one) => ownAddresses(one).includes(address)))
        throw new Error('You have this address already.')
      const state = await need(domainOf(address)).make(address, row.email)
      const rest = waiting().filter((one) => one.address !== address)
      if (state === 'ready') {
        keep(rest)
        return { state, note: await finish({ address, name, accountId, send }) }
      }
      keep([...rest, { address, name, accountId, send, since: Date.now() }])
      emit({ type: 'accounts' })
      schedule()
      return { state, note: '' }
    },
    async drop(accountId: number, address: string) {
      const row = rowOf(accountId)
      const alias = row.aliases.find((one) => one.address === address)
      if (alias) await need(domainOf(address)).drop(address, alias.all ? row.email : '')
      keep(waiting().filter((one) => one.address !== address))
      setAliases(
        row,
        row.aliases.filter((one) => one.address !== address),
      )
      learn(address, null)
      await tidy()
    },
    async send(accountId: number, address: string, on: boolean) {
      const row = rowOf(accountId)
      if (on) await need(domainOf(address)).sendFrom(domainOf(address))
      setAliases(
        row,
        row.aliases.map((one) =>
          one.address === address && one.by ? { ...one, by: on ? 'cloudflare' : 'nobody' } : one,
        ),
      )
      if (!on) learn(address, { refused: false })
    },
    /** Sends mail from one of these addresses. Does nothing for every other one. */
    async deliver(row: AccountRow, { from, to }: { from: string; to: string[] }, raw: Buffer) {
      const alias = row.aliases.find((one) => one.address === from.toLowerCase())
      const itself = row.provider === 'cloudflare' && row.email === from.toLowerCase()
      if (!itself && alias?.by !== 'cloudflare') return null
      const address = from.toLowerCase()
      const say = (refused: boolean) => {
        if (itself || !!factsOf(address)?.refused === refused) return
        learn(address, { refused })
        emit({ type: 'accounts' })
      }
      // Mail to yourself also goes out on the free plan, so it proves nothing.
      const mine = store.accounts().flatMap(ownAddresses)
      return need(domainOf(address))
        .send(address, to, raw.toString())
        .then(
          (done) => {
            if (to.some((one) => !mine.includes(one.toLowerCase()))) say(false)
            return done
          },
          (error: unknown) => {
            if (error instanceof Refusal && error.code === UNPAID) say(true)
            throw Object.assign(error as Error, { host: 'Cloudflare' })
          },
        )
    },
    tidy,
    /** Where a mailbox is, and who can look into it. */
    async home(address: string) {
      const domain = domainOf(address)
      const cloud = need(domain)
      const house = read<Record<string, House>>(HOMES, {})[domain] ?? (await cloud.house(domain))
      return { cloud, house }
    },
    /** Gives an address its own mailbox. Mail that went to another account before comes here from now on. */
    async settle(
      raw: string,
    ): Promise<{ address: string; name: string; key: string; note: string }> {
      const address = raw.trim().toLowerCase()
      if (!isLocal(address.split('@')[0] ?? '') || !ADDRESS.test(address) || address.includes('+'))
        throw new Error('Use letters, numbers, dots and dashes before the @.')
      const old = store.accounts().find((one) => ownAddresses(one).includes(address))
      const alias = old?.aliases.find((one) => one.address === address && one.by)
      if (old && !alias) throw new Error('You have this address already.')
      if (alias?.all)
        throw new Error('This address also gets the mail to every other name. Turn that off first.')
      const domain = domainOf(address)
      const cloud = need(domain)
      try {
        const house = await cloud.house(domain)
        await cloud.moveIn(address, old?.email)
        store.setNote(HOMES, JSON.stringify({ ...read(HOMES, {}), [domain]: house }))
      } catch (error) {
        // The sign-in, or a key from before, may not do this.
        if (error instanceof Refusal && (error.status === 401 || error.status === 403))
          return { address, name: '', key: error.message, note: '' }
        throw error
      }
      const note = await cloud.sendFrom(domain).then(
        () => '',
        (error) => `You can’t send from it yet. ${textOf(error)}`,
      )
      keep(waiting().filter((one) => one.address !== address))
      if (old && alias) {
        setAliases(
          rowOf(old.id),
          rowOf(old.id).aliases.filter((one) => one.address !== address),
        )
        learn(address, null)
      }
      return { address, name: alias?.name || old?.name || '', key: '', note }
    },
    /** Takes a mailbox down with everything in it. New mail bounces before the old one goes. */
    async clear(address: string) {
      const { cloud, house } = await this.home(address)
      await cloud.drop(address)
      for (;;) {
        const some = await cloud.sql<{ id: string }>(
          house,
          'SELECT id FROM mail WHERE box = ? LIMIT 1000',
          [address],
        )
        if (!some.length) return
        await cloud.loseMail(
          house,
          some.map((one) => one.id),
        )
        for (let at = 0; at < some.length; at += 90) {
          const ids = some.slice(at, at + 90).map((one) => one.id)
          await cloud.sql(house, `DELETE FROM mail WHERE id IN (${ids.map(() => '?').join()})`, ids)
        }
      }
    },
    /** A sign-in that is just being renewed has to be kept first, or it would be lost. */
    async close() {
      closed = true
      clearTimeout(timer)
      clearTimeout(round)
      const renewed = async () => {
        while (renewing.size) await Promise.allSettled(renewing.values())
      }
      await Promise.race([renewed(), new Promise((done) => setTimeout(done, 3000).unref())])
    },
  }
}
