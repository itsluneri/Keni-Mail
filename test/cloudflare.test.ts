import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import { blankDraft, replyDraft } from '../src/shared/draft.ts'
import { KEY_PAGE } from '../src/shared/cloudflare.ts'
import type { EngineEvent, ProviderId } from '../src/shared/types.ts'
import { KEY, startCloudflare } from './cloudflare.ts'
import { startImap, startSmtp, type Seed } from './servers.ts'

const ME = 'leni@keni.test'
const PASS = 'test-password'
const HELLO = 'hello@shop.example'
const DOMAIN = 'shop.example'

async function until(check: () => unknown, label: string, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  assert.fail(`Timed out: ${label}`)
}

const mail = (subject: string, more: Partial<Seed> = {}): Seed => ({
  from: ['Nora', 'nora@example.com'],
  subject,
  text: `About ${subject}.`,
  at: new Date(Date.now() - 60_000),
  ...more,
})

async function start(
  options: Parameters<typeof startCloudflare>[0] = {},
  INBOX = [mail('First')],
  provider: ProviderId = 'custom',
) {
  const cloud = await startCloudflare(options)
  const imap = await startImap(ME, PASS, { INBOX, Sent: [] })
  const smtp = await startSmtp(ME, PASS)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const open = () =>
    createEngine({
      shop: FREE,
      dir,
      encrypt: async (text) => Buffer.from(text).toString('base64'),
      decrypt: async (text) => Buffer.from(text, 'base64').toString(),
      // What the user does in the browser.
      openExternal: (url) => void fetch(url).catch(() => {}),
      openPath: async () => {},
      emit: (event) => events.push(event),
      cloudflare: {
        base: cloud.base,
        pause: 40,
        door: `${cloud.base}/door`,
        app: { client: 'keni-client', scope: 'offline_access zone.read' },
        names: `${cloud.base}/names`,
      },
    })
  let engine = await open()
  const id = await engine.api.addAccount({
    email: ME,
    name: 'Leni',
    provider,
    username: ME,
    password: PASS,
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
  })
  const ready = () => until(() => engine.api.accounts()[0]?.state === 'ready', 'sync')
  await ready()
  return {
    id,
    cloud,
    imap,
    smtp,
    dir,
    events,
    api: () => engine.api,
    account: () => engine.api.accounts()[0]!,
    said: () => events.flatMap((one) => (one.type === 'did' ? [one.text] : [])),
    make: (send = false) => engine.api.makeAddress({ address: HELLO, accountId: id, send }),
    async reopen() {
      await engine.close()
      engine = await open()
      await ready()
    },
    async stop() {
      await engine.close()
      await Promise.all([cloud.stop(), imap.stop(), smtp.stop()])
      await rm(dir, { recursive: true, force: true })
    },
  }
}

test('a new address starts by itself once the user has said yes', async () => {
  const one = await start()
  try {
    await assert.rejects(one.make(), /Connect Cloudflare/)
    await assert.rejects(one.api().cloudflareKey(DOMAIN, 'nope'), /doesn’t look like a key/)
    await assert.rejects(
      one.api().cloudflareKey(DOMAIN, 'cfut_wrong-0123456789abcdef'),
      /doesn’t know this key/,
    )
    await assert.rejects(one.api().cloudflareKey('other.example', KEY), /can’t see other.example/)
    assert.deepEqual(await one.api().cloudflare(DOMAIN), { known: false, connect: true })
    await one.api().cloudflareKey(DOMAIN, ` ${KEY}\n`)
    assert.equal((await one.api().cloudflare(DOMAIN)).known, true)

    assert.deepEqual(await one.make(), { state: 'confirm', note: '' })
    assert.deepEqual(one.account().waiting, [HELLO])
    assert.deepEqual(one.account().aliases, [])
    assert.equal(one.cloud.state.rules.length, 0)

    await one.reopen()
    assert.deepEqual(one.account().waiting, [HELLO], 'it keeps waiting after a restart')
    one.cloud.confirm()
    await until(() => one.account().aliases.length, 'the address')
    assert.deepEqual(one.account().aliases, [{ name: '', address: HELLO, by: 'nobody', unread: 0 }])
    assert.deepEqual(one.account().waiting, [])
    assert.deepEqual(one.said(), [`${HELLO} is ready`])
    const [rule] = one.cloud.state.rules
    assert.equal(rule?.matchers[0]?.value, HELLO)
    assert.deepEqual(rule?.actions, [{ type: 'forward', value: [ME] }])
    await assert.rejects(one.make(), /have this address already/)
  } finally {
    await one.stop()
  }
})

test('an address that only receives is yours, but never the sender', async () => {
  const one = await start({}, [mail('For the shop', { to: HELLO, id: '<shop@x>' })])
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.make()
    one.cloud.confirm()
    await until(() => one.account().aliases.length, 'the address')
    const row = one.api().threads(one.id, { kind: 'role', role: 'inbox' }, 5).rows[0]!
    const thread = one.api().thread(one.id, row.id)!
    const reply = replyDraft(one.account(), thread, thread.messages[0]!, true, {
      html: '',
      left: [],
      date: '',
    })
    assert.equal(reply.from, undefined)
    assert.deepEqual(reply.cc, [], 'you don’t write to yourself')
    one.api().updateAccount(one.id, { aliases: [{ name: 'Shop', address: HELLO }] })
    assert.equal(one.account().aliases[0]?.by, 'nobody', 'a new name changes nothing about that')
  } finally {
    await one.stop()
  }
})

test('the address shows up like an account, with only its own mail', async () => {
  const one = await start({}, [
    mail('Private', { to: ME, id: '<private@x>' }),
    mail('For the shop', { to: `"Shop" <${HELLO.replace('hello', 'Hello')}>`, id: '<shop@x>' }),
    mail('For another', { to: `say-${HELLO}`, id: '<another@x>' }),
  ])
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.make()
    one.cloud.confirm()
    await until(() => one.account().aliases.length, 'the address')
    const api = one.api()
    const inbox = { kind: 'role', role: 'inbox' } as const
    const subjects = (only?: string) =>
      api.threads(one.id, inbox, 9, 'newest', only).rows.map((row) => row.subject)
    assert.equal(subjects().length, 3, 'the account still shows everything')
    assert.deepEqual(subjects(HELLO), ['For the shop'])
    assert.equal(api.counts(one.id, HELLO).unread['inbox'], 1)
    assert.equal(api.counts(one.id).unread['inbox'], 3)
    assert.equal(one.account().aliases[0]?.unread, 1)

    assert.equal(api.readAll(one.id, inbox, HELLO), 1, 'the other mails stay unread')
    assert.equal(api.counts(one.id).unread['inbox'], 2)
    assert.equal(one.account().aliases[0]?.unread, 0)

    await one.imap.deliver(mail('A second one', { to: HELLO, id: '<second@x>' }))
    api.sync(one.id)
    await until(() => subjects(HELLO).length === 2, 'new mail shows up there too')
    assert.equal(api.shelves(one.id, HELLO).snoozed.length, 0)

    const { rows } = api.threads(one.id, { kind: 'search', query: 'for' }, 9, 'newest', HELLO)
    assert.deepEqual(
      rows.map((row) => row.subject),
      ['For the shop'],
    )
  } finally {
    await one.stop()
  }
})

test('mail from the address goes out through Cloudflare, and answers find it', async () => {
  const one = await start()
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.make(true)
    one.cloud.confirm()
    await until(() => one.account().aliases[0]?.by === 'cloudflare', 'the address')
    assert.deepEqual(
      one.cloud.state.sending.map((it) => it.name),
      [DOMAIN],
    )
    const draft = blankDraft(one.account(), {
      id: 'offer',
      from: { name: '', address: HELLO },
      to: [{ name: 'Nora', address: 'nora@example.com' }],
      bcc: [{ name: '', address: 'quiet@example.com' }],
      subject: 'Offer',
      html: '<div>Hi</div>',
    })
    one.api().saveDraft(draft)
    one.api().send('offer', Date.now())
    await until(() => one.imap.count('Sent') === 1, 'the copy in Sent')
    assert.equal(one.smtp.received.length, 0)
    const [sent] = one.cloud.state.sent
    assert.equal(sent?.from, HELLO)
    assert.deepEqual(sent?.recipients, ['nora@example.com', 'quiet@example.com'])
    assert.match(sent?.mime_message ?? '', /^From: Leni <hello@shop\.example>/m)
    assert.doesNotMatch(sent?.mime_message ?? '', /quiet@example/)
    const [copy] = one.imap.raws('Sent')
    const id = /^Message-ID: (<cf-\d+@shop\.example>)\r?$/m.exec(copy ?? '')?.[1] ?? ''
    assert.ok(id, 'the copy has the ID that Cloudflare gave it')
    assert.match(copy ?? '', /quiet@example/)

    await one.imap.deliver(mail('Re: Offer', { to: HELLO, parents: [id] }))
    one.api().sync(one.id)
    const rows = () => one.api().threads(one.id, { kind: 'role', role: 'inbox' }, 5).rows
    await until(() => rows().some((row) => row.subject.includes('Offer')), 'the answer')
    await until(() => rows().some((row) => row.count === 2), 'both in one conversation')
  } finally {
    await one.stop()
  }
})

test('on the free plan it says why a mail didn’t go out', async () => {
  const one = await start({ only: ME })
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.make(true)
    one.cloud.confirm()
    await until(() => one.account().aliases[0]?.by === 'cloudflare', 'the address')
    one.api().saveDraft(
      blankDraft(one.account(), {
        id: 'x',
        from: { name: '', address: HELLO },
        to: [{ name: '', address: 'nora@example.com' }],
        subject: 'Hi',
        html: 'Hi',
      }),
    )
    one.api().send('x', Date.now())
    await until(() => one.api().draft('x')?.state === 'failed', 'the refusal')
    assert.match(one.api().draft('x')?.error ?? '', /paid plan/)
    await one.api().sendFrom(one.id, HELLO, false)
    assert.equal(one.account().aliases[0]?.by, 'nobody')
  } finally {
    await one.stop()
  }
})

test('Gmail hides mail to yourself, and the app says so', async () => {
  const one = await start({}, undefined, 'gmail')
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.make()
    one.cloud.confirm()
    await until(() => one.account().aliases.length, 'the address')
    const send = async (id: string, address: string) => {
      one.api().saveDraft(blankDraft(one.account(), { id, to: [{ name: '', address }] }))
      one.api().send(id, Date.now())
      const sent = () => one.events.find((it) => it.type === 'sent' && it.draftId === id)
      await until(sent, 'sent')
      const event = sent()
      return event?.type === 'sent' ? (event.note ?? '') : ''
    }
    assert.match(await send('self', HELLO), /only find it in Sent.*hello@shop\.example/)
    assert.equal(await send('nora', 'nora@example.com'), '')
  } finally {
    await one.stop()
  }
})

const DAY = 86_400_000
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString()
const paid = (state: string, days: number) => [
  { state: 'Paid', current_period_end: inDays(300), rate_plan: { id: 'pro', public_name: 'Pro' } },
  {
    state,
    current_period_end: inDays(days),
    rate_plan: { id: 'workers_paid', public_name: 'Workers Paid' },
  },
]

test('it warns before the domain, the plan or the key runs out', async () => {
  const one = await start()
  try {
    const { state } = one.cloud
    Object.assign(state, { ends: inDays(200), plans: paid('Paid', 12) })
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.make(true)
    one.cloud.confirm()
    await until(() => one.account().aliases[0]?.health, 'the first look')
    const health = () => one.account().aliases[0]!.health!
    const titles = () => health().warnings.map((it) => it.title)
    const look = () => one.api().checkAddress(HELLO)
    const notes = () => one.events.flatMap((it) => (it.type === 'notify' ? [it.title] : []))
    assert.deepEqual(titles(), [])
    assert.equal(health().plan?.name, 'Workers Paid')
    assert.equal(health().domain?.seller, 'Names')
    assert.equal(health().keyEnds, 0, 'this key never stops')

    // Cloudflare knows more than the registry when it sold the domain itself.
    state.sold = { expires_at: inDays(40), auto_renew: false }
    await look()
    assert.match(titles().join(), /^shop\.example runs out on /)
    assert.match(health().warnings[0]!.text, /Renew it at Cloudflare/)
    assert.equal(health().warnings[0]!.bad, false)
    await look()
    assert.equal(notes().length, 1, 'said once')
    one.api().hushWarning(health().warnings[0]!.id)
    assert.equal(health().warnings[0]!.hushed, true)
    state.sold = { expires_at: inDays(5), auto_renew: false }
    await look()
    assert.equal(health().warnings[0]!.bad, true)
    assert.equal(health().warnings[0]!.hushed, undefined, 'it comes back when it gets urgent')
    assert.equal(notes().length, 2)
    state.sold = { expires_at: inDays(20), auto_renew: true }
    await look()
    assert.deepEqual(titles(), [], 'it renews by itself')

    state.plans = paid('Cancelled', 10)
    state.keyEnds = inDays(2)
    await look()
    assert.match(
      titles().join('|'),
      /^The Cloudflare key .* stops on .*\|Your Cloudflare plan ends on /,
    )
    state.plans = paid('AwaitingPayment', 3)
    state.keyEnds = ''
    await look()
    assert.deepEqual(titles(), ['Cloudflare couldn’t charge you'])
    state.plans = paid('Cancelled', -1)
    await look()
    assert.deepEqual(titles(), ['Your Cloudflare plan has ended'])
    await one.api().sendFrom(one.id, HELLO, false)
    assert.deepEqual(titles(), [], 'it doesn’t send, so the plan doesn’t matter')

    state.deny = '/zones'
    await look()
    assert.deepEqual(titles(), ['The Cloudflare key for shop.example stopped'])
    state.down = '/zones'
    await look()
    assert.equal(titles().length, 1, 'without internet the last answer stays')
  } finally {
    await one.stop()
  }
})

test('it notices what somebody changed at Cloudflare, and sets it right again', async () => {
  const one = await start()
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    await one.make()
    one.cloud.confirm()
    await until(() => one.account().aliases[0]?.health, 'the first look')
    const { state } = one.cloud
    const kinds = async () => {
      await one.api().checkAddress(HELLO)
      return one.account().aliases[0]!.health!.warnings.map((it) => it.id.split(':')[0])
    }
    const fix = async () => {
      assert.equal((await one.api().repairAddress(one.id, HELLO)).state, 'ready')
      assert.deepEqual(await kinds(), [])
    }
    assert.deepEqual(await kinds(), [])
    state.rules = []
    assert.deepEqual(await kinds(), ['gone'])
    await fix()
    state.rules[0]!.enabled = false
    assert.deepEqual(await kinds(), ['off'])
    await fix()
    state.rules[0]!.actions = [{ type: 'forward', value: ['other@example.com'] }]
    assert.deepEqual(await kinds(), ['moved'])
    await fix()
    assert.deepEqual(state.rules[0]?.actions, [{ type: 'forward', value: [ME] }])
    state.records = 'misconfigured'
    assert.deepEqual(await kinds(), ['records'])
    await fix()
    state.zone = 'moved'
    assert.deepEqual(await kinds(), ['zone'])
  } finally {
    await one.stop()
  }
})

test('an address has its own settings', async () => {
  const one = await start({}, [
    mail('For the shop', { to: HELLO, id: '<shop@x>' }),
    mail('For anybody', { to: `info@${DOMAIN}`, id: '<any@x>' }),
  ])
  try {
    const api = one.api()
    await api.cloudflareKey(DOMAIN, KEY)
    await one.make(true)
    one.cloud.confirm()
    await until(() => one.account().aliases.length, 'the address')
    const { state } = one.cloud
    const tune = (patch: Parameters<typeof api.tuneAddress>[2]) =>
      api.tuneAddress(one.id, HELLO, patch)
    const inbox = { kind: 'role', role: 'inbox' } as const
    const subjects = () =>
      api
        .threads(one.id, inbox, 9, 'newest', HELLO)
        .rows.map((row) => row.subject)
        .sort()
    const forward = { type: 'forward', value: [ME] }

    await tune({ name: 'The shop', signature: 'Shop team' })
    const alias = () => one.account().aliases[0]!
    assert.equal(alias().name, 'The shop')
    const blank = (address?: string) =>
      blankDraft(one.account(), address ? { from: { name: '', address } } : {})
    assert.match(blank(HELLO).html, /Shop team/)
    assert.doesNotMatch(blank().html, /Shop team/)

    assert.deepEqual(subjects(), ['For the shop'])
    await tune({ all: true })
    assert.deepEqual(state.rest, { enabled: true, matchers: [{ type: 'all' }], actions: [forward] })
    assert.deepEqual(subjects(), ['For anybody', 'For the shop'])
    const row = api.threads(one.id, inbox, 9).rows.find((it) => it.subject === 'For anybody')!
    const thread = api.thread(one.id, row.id)!
    const carried = { html: '', left: [], date: '' }
    const reply = replyDraft(one.account(), thread, thread.messages[0]!, true, carried)
    assert.equal(reply.from?.address, HELLO, 'answers don’t show the private address')
    assert.deepEqual(reply.cc, [])

    await tune({ off: true })
    assert.equal(state.rules[0]?.enabled, false)
    assert.equal(state.rest.enabled, false)
    await api.checkAddress(HELLO)
    assert.deepEqual(alias().health?.warnings, [], 'the user turned it off')
    await tune({ off: false })
    assert.equal(state.rules[0]?.enabled, true)
    assert.equal(state.rest.enabled, true)
    await tune({ all: false })
    assert.equal(state.rest.enabled, false)
    assert.equal(alias().all, undefined)

    state.rest = { enabled: true, actions: [{ type: 'forward', value: ['other@example.com'] }] }
    await assert.rejects(tune({ all: true }), /goes to other@example\.com already/)
    assert.equal(alias().all, undefined)
    api.updateAccount(one.id, { aliases: [{ name: 'Shop', address: HELLO }] })
    assert.equal(alias().signature, 'Shop team', 'a new name keeps the rest')
  } finally {
    await one.stop()
  }
})

test('the mail of an address can land in another account', async () => {
  const one = await start()
  try {
    const api = one.api()
    await api.cloudflareKey(DOMAIN, KEY)
    await one.make(true)
    one.cloud.confirm()
    await until(() => one.account().aliases.length, 'the address')
    await api.tuneAddress(one.id, HELLO, { all: true, signature: 'Shop team' })
    const account = one.account()
    const second = await api.addAccount({
      email: 'two@keni.test',
      name: 'Two',
      provider: 'custom',
      username: ME,
      password: PASS,
      imap: account.imap,
      smtp: account.smtp,
    })
    const of = (id: number) => api.accounts().find((it) => it.id === id)!.aliases[0]
    assert.equal((await api.moveAddress(one.id, HELLO, second)).state, 'confirm')
    assert.equal(of(one.id)?.moving, 'two@keni.test', 'it stays until the user says yes')
    assert.deepEqual(one.cloud.state.rules[0]?.actions[0]?.value, [ME])
    one.cloud.confirm()
    await until(() => of(second), 'it moved')
    assert.equal(of(one.id), undefined)
    assert.equal(of(second)?.signature, 'Shop team')
    assert.equal(of(second)?.by, 'cloudflare')
    assert.deepEqual(one.cloud.state.rules[0]?.actions[0]?.value, ['two@keni.test'])
    assert.deepEqual(one.cloud.state.rest.actions[0]?.value, ['two@keni.test'])

    await api.dropAddress(second, HELLO)
    assert.equal(one.cloud.state.rest.enabled, false, 'nothing keeps forwarding')
    assert.deepEqual(one.cloud.state.rules, [])
  } finally {
    await one.stop()
  }
})

test('without sending the address still receives', async () => {
  const one = await start({ may: false })
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    one.cloud.state.goals.push({ id: 'g0', email: ME, verified: new Date().toISOString() })
    const { state, note } = await one.make(true)
    assert.equal(state, 'ready')
    assert.match(note, /can’t send from it yet/)
    assert.equal(one.account().aliases[0]?.by, 'nobody')
  } finally {
    await one.stop()
  }
})

test('nothing that is there gets broken', async () => {
  const taken = await start({ mx: true })
  try {
    await taken.api().cloudflareKey(DOMAIN, KEY)
    await assert.rejects(taken.make(), /Another service handles the mail/)
    assert.deepEqual(taken.cloud.state.goals, [], 'nobody gets a mail about it')
  } finally {
    await taken.stop()
  }
  const one = await start()
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    const other = {
      id: 'r0',
      enabled: true,
      matchers: [{ type: 'literal', field: 'to', value: HELLO }],
      actions: [{ type: 'forward', value: ['someone@else.example'] }],
    }
    one.cloud.state.rules.push(other)
    await assert.rejects(one.make(), /goes to someone@else\.example/)
    assert.deepEqual(one.cloud.state.rules, [other])
    one.cloud.state.rules = []
    one.cloud.state.deny = '/rules'
    await assert.rejects(one.make(), /“Email Routing Rules: Edit” is missing/)
    for (const address of [
      'a b@shop.example',
      '@shop.example',
      'x..y@shop.example',
      '-@shop.example',
    ])
      await assert.rejects(
        one.api().makeAddress({ address, accountId: one.id, send: false }),
        /letters, numbers/,
      )
  } finally {
    await one.stop()
  }
})

test('removing it deletes the rule and the key, and the key is never plain on disk', async () => {
  const one = await start()
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    one.cloud.state.goals.push({ id: 'g0', email: ME, verified: new Date().toISOString() })
    await one.make()
    assert.equal(one.cloud.state.rules.length, 1)
    for (const name of await readdir(one.dir)) {
      if (!name.startsWith('mail.db')) continue
      assert.ok(!(await readFile(join(one.dir, name))).includes(KEY), name)
    }
    assert.ok(!JSON.stringify(one.api().settings()).includes('cloudflare'))
    one.cloud.state.down = '/'
    await assert.rejects(one.api().dropAddress(one.id, HELLO), /can’t be reached/)
    assert.equal(one.account().aliases.length, 1, 'it stays until it is really gone')
    one.cloud.state.down = ''
    await one.api().dropAddress(one.id, HELLO)
    assert.deepEqual([one.cloud.state.rules.length, one.account().aliases.length], [0, 0])
    assert.equal((await one.api().cloudflare(DOMAIN)).known, false)
  } finally {
    await one.stop()
  }
})

test('signing in at Cloudflare works without a key, and lasts', async () => {
  // A pass that is over right away has to be renewed for every step.
  const one = await start({ lasts: 1 })
  try {
    await one.api().cloudflareConnect(DOMAIN)
    assert.equal((await one.api().cloudflare(DOMAIN)).known, true)
    one.cloud.state.goals.push({ id: 'g0', email: ME, verified: new Date().toISOString() })
    assert.deepEqual(await one.make(true), { state: 'ready', note: '' })
    await one.reopen()
    one.api().saveDraft(
      blankDraft(one.account(), {
        id: 'hi',
        from: { name: '', address: HELLO },
        to: [{ name: '', address: 'nora@example.com' }],
        subject: 'Hi',
        html: 'Hi',
      }),
    )
    one.api().send('hi', Date.now())
    await until(() => one.cloud.state.sent.length === 1, 'the mail')
    await until(() => !one.api().draft('hi'), 'the end of sending')

    await one.api().dropAddress(one.id, HELLO)
    await until(() => one.cloud.state.asked.includes('POST /door/revoke'), 'signing out there')
    assert.equal((await one.api().cloudflare(DOMAIN)).known, false)
  } finally {
    await one.stop()
  }
})

test('the wrong Cloudflare account and a lost sign-in are said clearly', async () => {
  const one = await start({ lasts: 1 })
  try {
    await assert.rejects(
      one.api().cloudflareConnect('other.example'),
      /other\.example isn’t in that Cloudflare account/,
    )
    await one.api().cloudflareConnect(DOMAIN)
    one.cloud.state.goals.push({ id: 'g0', email: ME, verified: new Date().toISOString() })
    await one.make()
    one.cloud.state.signedOut = true
    await assert.rejects(one.api().sendFrom(one.id, HELLO, true), /signed Keni Mail out/)
    assert.equal((await one.api().cloudflare(DOMAIN)).known, false, 'so it can connect again')
    one.cloud.state.signedOut = false
    await one.api().cloudflareConnect(DOMAIN)
    const ended = () => one.cloud.state.asked.filter((it) => it === 'POST /door/revoke').length
    const before = ended()
    await one.api().cloudflareConnect(DOMAIN)
    assert.equal(ended(), before, 'connecting again doesn’t end the new sign-in')
    await one.api().sendFrom(one.id, HELLO, true)
    assert.equal(one.account().aliases[0]?.by, 'cloudflare')
  } finally {
    await one.stop()
  }
})

test('a mail that may have gone out isn’t sent again by itself', async () => {
  const one = await start()
  try {
    await one.api().cloudflareKey(DOMAIN, KEY)
    one.cloud.state.goals.push({ id: 'g0', email: ME, verified: new Date().toISOString() })
    await one.make(true)
    const draft = (id: string) =>
      one.api().saveDraft(
        blankDraft(one.account(), {
          id,
          from: { name: '', address: HELLO },
          to: [{ name: '', address: 'nora@example.com' }],
          subject: id,
          html: 'Hi',
        }),
      )
    draft('cut')
    one.cloud.state.down = 'send_raw'
    one.api().send('cut', Date.now())
    await until(() => one.api().draft('cut')?.state === 'failed', 'the end')
    assert.match(one.api().draft('cut')?.error ?? '', /may have arrived/)
    await one.cloud.stop()
    draft('offline')
    one.api().send('offline', Date.now())
    await until(() => (one.api().draft('offline')?.sendAt ?? 0) > Date.now(), 'another try later')
    assert.equal(one.api().draft('offline')?.state, 'scheduled')
  } finally {
    await one.stop()
  }
})

test('the page for a new key asks for the right things', () => {
  const url = new URL(KEY_PAGE)
  assert.equal(url.origin + url.pathname, 'https://dash.cloudflare.com/profile/api-tokens')
  const asked = JSON.parse(url.searchParams.get('permissionGroupKeys') ?? '') as { key: string }[]
  assert.equal(asked.length, 6)
})

test('one command registers the app at Cloudflare and never keeps the token', async () => {
  const cloud = await startCloudflare()
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const file = join(dir, 'app.ts')
  /** Copies something and presses Enter a few times. */
  const run = (copied: string) =>
    new Promise<{ code: number | null; said: string }>((done) => {
      const env = {
        ...process.env,
        KENI_CLOUDFLARE_API: cloud.base,
        KENI_CLOUDFLARE_FILE: file,
        KENI_CLOUDFLARE_COPIED: copied,
      }
      const it = spawn(process.execPath, ['scripts/cloudflare.js'], { env })
      let said = ''
      const hear = (text: Buffer) => {
        said += String(text)
        if (said.endsWith('Enter. ')) it.stdin.write('\n')
      }
      it.stdout.on('data', hear)
      it.stderr.on('data', hear)
      it.on('close', (code) => done({ code, said }))
    })
  try {
    const nothing = await run('hello there')
    assert.equal(nothing.code, 1)
    assert.match(nothing.said, /isn’t a token/)
    const wrong = await run('cfut_wrong-0123456789abcdef-0123456789')
    assert.equal(wrong.code, 1, 'it ends normally, without a crash')
    assert.match(wrong.said, /doesn’t know this token[^]*Nothing was changed/)
    cloud.state.deny = 'oauth_clients'
    const less = await run(KEY)
    assert.equal(less.code, 1)
    assert.match(less.said, /Does the token have OAuth Clients, Edit\?/)
    cloud.state.deny = ''
    assert.deepEqual(await readdir(dir), [])
    const right = await run(` ${KEY}\r\n`)
    assert.equal(right.code, 0, right.said)
    for (const { said } of [less, right]) assert.ok(!said.includes(KEY))
    const [client] = cloud.state.clients
    assert.equal(client?.token_endpoint_auth_method, 'none')
    assert.deepEqual(client?.redirect_uris, ['http://localhost:38271/cloudflare'])
    const extra = ['email-sending.write', 'billing.read', 'registrar-domains.read']
    assert.deepEqual(client?.optional_scopes, extra)
    const text = await readFile(file, 'utf8')
    assert.match(text, /client: 'made-client'/)
    assert.match(text, /scope: 'offline_access zone\.read zone-settings\.write email-routing-rule/)
    assert.ok(!text.includes(KEY))

    // Once more brings an older one up to date and keeps its ID.
    Object.assign(client ?? {}, { scopes: ['zone.read'], optional_scopes: [] })
    await writeFile(file, text.replace(/ billing\S+ registrar[^']+/, ''))
    const again = await run(KEY)
    assert.equal(again.code, 0, again.said)
    assert.match(again.said, /registered already[^]*Done/)
    assert.equal(cloud.state.clients.length, 1)
    assert.deepEqual(client?.optional_scopes, extra)
    assert.equal(await readFile(file, 'utf8'), text)
  } finally {
    await cloud.stop()
    await rm(dir, { recursive: true, force: true })
  }
})
