import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Pace } from '../src/engine/account.ts'
import { ANY, fitsWanted, type Wanted } from '../src/shared/custom.ts'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import { messageDate } from '../src/engine/parse.ts'
import { NOT_AWAY } from '../src/shared/away.ts'
import { blankDraft, replyDraft } from '../src/shared/draft.ts'
import { blankRule, fitsRule } from '../src/shared/rules.ts'
import { dayOf, readQuery } from '../src/shared/search.ts'
import type { EngineEvent, Role } from '../src/shared/types.ts'
import { startImap, startSmtp, type Seed } from './servers.ts'

const ME = 'leni@keni.test'
const PASS = 'test-password'
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000)

async function until(check: () => unknown, label: string, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  assert.fail(`Timed out: ${label}`)
}

async function start(INBOX: Seed[], rest: Record<string, Seed[]> = {}, pace: Pace = {}) {
  const imap = await startImap(ME, PASS, { INBOX, Sent: [], ...rest })
  const smtp = await startSmtp(ME, PASS)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const engine = await createEngine({
    shop: FREE,
    dir,
    pace,
    encrypt: async (text) => Buffer.from(text).toString('base64'),
    decrypt: async (text) => Buffer.from(text, 'base64').toString(),
    openExternal: () => {},
    openPath: async () => {},
    emit: (event) => events.push(event),
  })
  const { api } = engine
  const id = await api.addAccount({
    email: ME,
    name: 'Leni',
    provider: 'custom',
    username: ME,
    password: PASS,
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
  })
  await until(() => api.accounts()[0]?.state === 'ready', 'first sync')
  api.setSettings({ notify: 'all' })
  const inside = (role: Role) => api.threads(id, { kind: 'role', role }, 50).rows
  return {
    api,
    id,
    imap,
    smtp,
    events,
    inside,
    has: (role: Role, subject: string) => inside(role).some((row) => row.subject === subject),
    told: () => events.flatMap((one) => (one.type === 'notify' ? [one.body] : [])),
    undo() {
      const last = events.findLast((one) => one.type === 'did')
      assert.ok(last?.type === 'did' && last.undo)
      api.undoAi(last.undo)
    },
    async stop() {
      await engine.close()
      await Promise.all([imap.stop(), smtp.stop()])
      await rm(dir, { recursive: true, force: true })
    },
  }
}

const mail = (name: string, subject: string, at = 5, patch: Partial<Seed> = {}): Seed => ({
  from: [name, `${name.toLowerCase()}@example.com`],
  subject,
  text: `About ${subject}.`,
  at: ago(at),
  ...patch,
})

test('a rule fits only when everything in it fits', () => {
  const it = {
    accountId: 1,
    from: { name: 'Ida Holm', address: 'ida@example.com' },
    to: [{ name: '', address: 'team@own.dev' }],
    subject: 'Invoice 12',
    files: true,
  }
  const fits = (patch: Parameters<typeof blankRule>[0]) => fitsRule(blankRule(patch), it)
  assert.ok(fits({ from: 'ida@example.com' }))
  assert.ok(fits({ from: 'holm' }))
  assert.ok(fits({ from: '@example.com', subject: 'receipt, invoice', files: true }))
  assert.ok(fits({ to: 'TEAM@own.dev', accountId: 1 }))
  assert.ok(!fits({}))
  assert.ok(!fits({ from: 'ida@example.com', on: false }))
  assert.ok(!fits({ from: 'ida@example.com', subject: 'party' }))
  assert.ok(!fits({ from: 'ida@example.com', accountId: 2 }))
  // Only the end of an address says who it’s from.
  const fake = { ...it, from: { name: 'x', address: 'a@example.com.evil.test' } }
  assert.ok(!fitsRule(blankRule({ from: '@example.com' }), fake))
})

test('rules move, mark and quiet new mail, and can sort the inbox', async () => {
  const one = await start([mail('Nora', 'Old invoice'), mail('Theo', 'Hello')])
  try {
    const folder = await one.api.addFolder(one.id, 'Bills')
    const rule = blankRule({ subject: 'invoice', move: `folder:${folder}`, read: true })
    assert.throws(() => one.api.saveRule(blankRule({ read: true })), /which mail/)
    assert.throws(() => one.api.saveRule(blankRule({ from: 'x' })), /what happens/)
    const id = one.api.saveRule(rule)
    one.api.saveRule(blankRule({ from: 'ida@example.com', star: true, quiet: true }))
    assert.equal(one.api.rules().length, 2)

    await one.imap.deliver(mail('Nora', 'New invoice', 0))
    await one.imap.deliver(mail('Ida', 'Quiet one', 0))
    await one.imap.deliver(mail('Theo', 'Loud one', 0))
    await until(() => one.has('inbox', 'Quiet one') && one.has('inbox', 'Loud one'), 'new mail')
    await until(() => one.told().length > 0, 'a notification')
    const bills = () => one.api.threads(one.id, { kind: 'folder', id: folder }, 50).rows
    await until(() => bills().length === 1, 'the invoice in its folder')
    assert.equal(bills()[0]?.unread, false)
    assert.ok(!one.has('inbox', 'New invoice'))
    assert.ok(one.inside('inbox').find((row) => row.subject === 'Quiet one')?.starred)
    assert.deepEqual(one.told(), ['Loud one'])
    await until(() => one.imap.count('Bills') === 1, 'the server')

    assert.equal(one.api.runRule(id), 1)
    assert.equal(bills().length, 2)
    one.undo()
    assert.equal(bills().length, 1)
    assert.ok(one.has('inbox', 'Old invoice'))

    one.api.removeRule(id)
    assert.equal(one.api.rules().length, 1)
    one.undo()
    assert.equal(one.api.rules().length, 2)
  } finally {
    await one.stop()
  }
})

test('blocked senders land in Spam without a word', async () => {
  const one = await start([mail('Pest', 'Buy this'), mail('Theo', 'Hello')])
  try {
    one.api.block(one.id, 'Pest@example.com', true)
    assert.ok(one.has('junk', 'Buy this') && !one.has('inbox', 'Buy this'))
    assert.deepEqual(one.api.accounts()[0]?.blocked, [
      { name: 'Pest', address: 'pest@example.com' },
    ])
    await one.imap.deliver(mail('Pest', 'Buy that', 0))
    await until(() => one.has('junk', 'Buy that'), 'the next one')
    assert.deepEqual(one.told(), [])
    one.api.block(one.id, 'pest@example.com', false)
    await one.imap.deliver(mail('Pest', 'Sorry', 0))
    await until(() => one.has('inbox', 'Sorry'), 'mail after unblocking')
    assert.throws(() => one.api.block(one.id, ME, true), /own address/)
  } finally {
    await one.stop()
  }
})

test('answers in a muted conversation skip the inbox', async () => {
  const one = await start([mail('Nora', 'Party', 9, { id: '<p@x>' })])
  try {
    const [row] = one.inside('inbox')
    assert.ok(row)
    one.api.mute([row.id], true)
    assert.ok(one.has('archive', 'Party'))
    assert.equal(one.api.thread(one.id, row.id)?.muted, true)
    await one.imap.deliver(mail('Theo', 'Re: Party', 0, { parents: ['<p@x>'] }))
    await until(() => (one.api.thread(one.id, row.id)?.messages.length ?? 0) === 2, 'the answer')
    await until(() => one.inside('inbox').length === 0, 'an empty inbox')
    assert.deepEqual(one.told(), [])
    one.undo()
    assert.equal(one.api.thread(one.id, row.id)?.muted, false)
    assert.ok(one.has('inbox', 'Party'))
  } finally {
    await one.stop()
  }
})

test('mail comes and goes from your other addresses', async () => {
  const one = await start([
    mail('Nora', 'For the shop', 9, { to: 'shop@keni.test, theo@example.com', id: '<s@x>' }),
  ])
  try {
    assert.throws(
      () => one.api.updateAccount(one.id, { aliases: [{ name: '', address: 'nope' }] }),
      /isn’t an email/,
    )
    assert.throws(
      () => one.api.updateAccount(one.id, { aliases: [{ name: '', address: ME }] }),
      /main address/,
    )
    one.api.updateAccount(one.id, {
      aliases: [{ name: 'The shop', address: 'Shop@keni.test' }],
    })
    const account = one.api.accounts()[0]
    assert.ok(account)
    assert.deepEqual(account.aliases, [{ name: 'The shop', address: 'shop@keni.test' }])

    const [row] = one.inside('inbox')
    assert.ok(row)
    await until(() => one.api.thread(one.id, row.id)?.messages[0]?.text, 'the text')
    const thread = one.api.thread(one.id, row.id)
    const [message] = thread?.messages ?? []
    assert.ok(thread && message)
    const carried = { html: '', left: [], date: 'today' }
    const draft = replyDraft(account, thread, message, true, carried)
    assert.equal(draft.from?.address, 'shop@keni.test')
    assert.deepEqual(
      [...draft.to, ...draft.cc].map((who) => who.address),
      ['nora@example.com', 'theo@example.com'],
    )
    one.api.saveDraft(draft)
    one.api.send(draft.id, Date.now())
    await until(() => one.smtp.received.length === 1, 'the reply')
    const [out] = one.smtp.received
    assert.equal(out?.from, 'shop@keni.test')
    assert.match(out?.raw ?? '', /^From: The shop <shop@keni\.test>/m)
    await until(() => (one.api.thread(one.id, row.id)?.messages.length ?? 0) === 2, 'it in Sent')
    assert.equal(one.api.thread(one.id, row.id)?.messages.at(-1)?.mine, true)

    // An address that’s gone never turns into the main one behind your back.
    const late = blankDraft(account, {
      from: { name: '', address: 'shop@keni.test' },
      to: [{ name: '', address: 'nora@example.com' }],
      subject: 'Later',
    })
    one.api.updateAccount(one.id, { aliases: [] })
    one.api.saveDraft(late)
    one.api.send(late.id, Date.now())
    await until(() => one.api.draft(late.id)?.state === 'failed', 'the refusal')
    assert.match(one.api.draft(late.id)?.error ?? '', /isn’t one of your addresses/)
    assert.equal(one.smtp.received.length, 1)
  } finally {
    await one.stop()
  }
})

test('people hear once that you’re away, machines never', async () => {
  const one = await start([mail('Nora', 'Before')])
  try {
    const away = { ...NOT_AWAY, on: true, from: Date.now() - 60_000, text: 'Back on Monday.' }
    one.api.updateAccount(one.id, { away })
    await one.imap.deliver(
      mail('Shop', 'Sale', 0, { headers: { 'List-Unsubscribe': '<https://x.example.com>' } }),
    )
    await one.imap.deliver(
      mail('Robot', 'Also away', 0, { headers: { 'Auto-Submitted': 'auto-replied' } }),
    )
    await one.imap.deliver(mail('Group', 'To others', 0, { to: 'team@example.com' }))
    await one.imap.deliver(mail('Desk', 'Ticket', 0, { from: ['Desk', 'no-reply@example.com'] }))
    await one.imap.deliver(mail('Theo', 'Lunch?', 0, { id: '<l@x>' }))
    await until(() => one.smtp.received.length === 1, 'the answer')
    await one.imap.deliver(mail('Theo', 'Dinner?', 0))
    await until(() => one.has('inbox', 'Dinner?'), 'the second mail')
    await new Promise((resolve) => setTimeout(resolve, 200))
    assert.equal(one.smtp.received.length, 1)
    const [out] = one.smtp.received
    assert.deepEqual(out?.to, ['theo@example.com'])
    assert.match(out?.raw ?? '', /^Auto-Submitted: auto-replied/m)
    assert.match(out?.raw ?? '', /^In-Reply-To: <l@x>/m)
    assert.match(out?.raw ?? '', /^Subject: Out of office: Lunch\?/m)
    assert.match(out?.raw ?? '', /Back on Monday\./)

    one.api.updateAccount(one.id, { away: { ...away, until: Date.now() - 1000 } })
    await one.imap.deliver(mail('Ida', 'You there?', 0))
    await until(() => one.has('inbox', 'You there?'), 'mail after the time off')
    await new Promise((resolve) => setTimeout(resolve, 200))
    assert.equal(one.smtp.received.length, 1)
  } finally {
    await one.stop()
  }
})

test('templates are kept by name, and everything can be read or emptied', async () => {
  const one = await start([mail('Nora', 'One', 9), mail('Theo', 'Two', 8)], {
    Trash: [mail('Old', 'Gone', 99), mail('Old', 'Saved', 98)],
  })
  try {
    const id = one.api.saveTemplate({ name: 'Thanks', subject: 'Thank you', html: '<div>Hi</div>' })
    const same = one.api.saveTemplate({ name: 'thanks', subject: '', html: '<div>Hey</div>' })
    assert.equal(id, same)
    assert.deepEqual(one.api.templates(), [
      { id, name: 'thanks', subject: '', html: '<div>Hey</div>' },
    ])
    assert.throws(() => one.api.saveTemplate({ name: ' ', subject: '', html: '' }), /name/)
    one.api.removeTemplate(id)
    assert.equal(one.api.templates().length, 0)
    one.undo()
    assert.equal(one.api.templates()[0]?.name, 'thanks')

    assert.equal(one.api.readAll(one.id, { kind: 'role', role: 'inbox' }), 2)
    assert.ok(one.inside('inbox').every((row) => !row.unread))
    one.undo()
    assert.ok(one.inside('inbox').every((row) => row.unread))

    await until(() => one.inside('trash').length === 2, 'the trash')
    const saved = one.inside('trash').find((row) => row.subject === 'Saved')
    assert.ok(saved)
    one.api.act([saved.id], 'inbox')
    assert.equal(await one.api.empty(one.id, 'trash'), 1)
    assert.equal(one.inside('trash').length, 0)
    await until(() => one.imap.count('Trash') === 0, 'an empty trash on the server')
    assert.ok(one.has('inbox', 'Saved'))
    assert.equal(one.imap.count('INBOX'), 3)
  } finally {
    await one.stop()
  }
})

test('search knows dates, sizes and file names', async () => {
  const now = new Date(2026, 11, 28, 15).getTime()
  assert.equal(dayOf('2026-03', now), new Date(2026, 2, 1).getTime())
  assert.equal(dayOf('5.3.2026', now), new Date(2026, 2, 5).getTime())
  assert.equal(dayOf('7d', now), new Date(2026, 11, 21).getTime())
  assert.equal(dayOf('soon', now), 0)
  const it = readQuery('from:ida "two words" larger:1.5mb filename:"my file" after:2026', now)
  assert.deepEqual(it.from, ['ida'])
  assert.deepEqual(it.words, ['two words'])
  assert.deepEqual(it.names, ['my file'])
  assert.equal(it.larger, 1_572_864)
  assert.equal(it.after, new Date(2026, 0, 1).getTime())

  const one = await start([
    mail('Nora', 'Old plan', 60 * 24 * 40),
    mail('Theo', 'Big plan', 5, {
      files: [{ filename: 'Plan_final.pdf', content: Buffer.alloc(40_000, 7) }],
    }),
    mail('Ida', 'Small plan', 5),
  ])
  try {
    const found = (query: string) =>
      one.api
        .threads(one.id, { kind: 'search', query }, 50)
        .rows.map((row) => row.subject)
        .sort()
    await until(() => found('plan').length === 3, 'three mails')
    assert.deepEqual(found('before:30d'), ['Old plan'])
    assert.deepEqual(found('plan after:30d'), ['Big plan', 'Small plan'])
    assert.deepEqual(found('larger:20k'), ['Big plan'])
    assert.deepEqual(found('smaller:20k after:30d'), ['Small plan'])
    assert.deepEqual(found('filename:plan_f'), ['Big plan'])
    assert.deepEqual(found('filename:planXf'), [])
  } finally {
    await one.stop()
  }
})

test('mail that took days to arrive counts from when it came', () => {
  const day = 86_400_000
  const at = (sent: number, came: number) =>
    ({
      internalDate: new Date(came),
      envelope: { date: new Date(sent) },
    }) as Parameters<typeof messageDate>[0]
  const now = Date.now()
  assert.equal(messageDate(at(now - 3 * day, now - 1000), true), now - 1000)
  assert.equal(messageDate(at(now - 3 * day, now - 1000)), now - 3 * day)
  assert.equal(messageDate(at(now - 3600_000, now - 1000), true), now - 3600_000)
  assert.equal(messageDate(at(now - 40 * day, now - 9 * day), true), now - 40 * day)
})

test('an answer to an invitation reaches the organizer', async () => {
  const content = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    'UID:meet-1',
    'DTSTART:20990114T140000Z',
    'DTEND:20990114T143000Z',
    'ORGANIZER;CN=Ida:mailto:ida@example.com',
    'ATTENDEE;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:shop@keni.test',
    'SUMMARY:Layouts',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
  const one = await start([
    mail('Ida', 'Invitation: Layouts', 5, {
      files: [{ filename: 'invite.ics', content, contentType: 'text/calendar' }],
    }),
  ])
  try {
    one.api.updateAccount(one.id, { aliases: [{ name: '', address: 'shop@keni.test' }] })
    const [row] = one.inside('inbox')
    const message = row && one.api.thread(one.id, row.id)?.messages[0]
    assert.ok(message)
    assert.equal((await one.api.invite(message.id))?.title, 'Layouts')
    await one.api.answerInvite(message.id, 'yes')
    const [out] = one.smtp.received
    assert.deepEqual(out?.to, ['ida@example.com'])
    assert.equal(out?.from, 'shop@keni.test')
    assert.match(out?.raw ?? '', /method=REPLY/i)
    assert.equal((await one.api.invite(message.id))?.answer, 'yes')
  } finally {
    await one.stop()
  }
})

test('a phone gets less mail at once, and the older ones when somebody wants them', async () => {
  const many = Array.from({ length: 70 }, (_, at) => ({
    from: ['Nora', 'nora@example.com'] as [string, string],
    subject: `Mail ${at}`,
    text: 'Hi',
    at: ago(70 - at),
  }))
  const one = await start(many, {}, { page: 20, backfill: { inbox: 40 } })
  const count = () => one.api.threads(one.id, { kind: 'role', role: 'inbox' }, 200).rows.length
  try {
    await until(() => count() === 40, 'as many as it may get by itself')
    await new Promise((done) => setTimeout(done, 300))
    assert.equal(count(), 40)
    assert.ok(one.has('inbox', 'Mail 69'))
    await one.api.older(one.id, { kind: 'role', role: 'inbox' })
    assert.equal(count(), 60)
  } finally {
    await one.stop()
  }
})

test('a mailbox of one’s own shows what it was made for', async () => {
  const one = await start([
    { from: ['Nora', 'nora@shop.com'], subject: 'Your invoice', text: 'Hi', at: ago(50) },
    { from: ['Shop', 'news@shop.com'], subject: 'Winter sale', text: 'Hi', at: ago(40) },
    {
      from: ['Tim', 'tim@example.com'],
      subject: 'Lunch',
      text: 'The receipt is in here',
      at: ago(30),
      flags: ['\\Seen'],
    },
    { from: ['Eve', 'eve@notshop.com'], subject: 'Hello', text: 'Hi', at: ago(20) },
    { from: ['Ida', 'ida@example.com'], subject: 'Old', text: 'Hi', at: ago(60 * 24 * 40) },
  ])
  const shows = (want: Partial<Wanted>) =>
    one.api
      .threads(one.id, { kind: 'custom', want: { ...ANY, ...want } }, 50)
      .rows.map((row) => row.subject)
      .sort()
  try {
    await until(() => shows({ from: 'example.com' }).length === 2, 'all of it is here')
    await until(() => shows({ words: 'receipt' }).length === 1, 'the words are here')
    assert.deepEqual(shows({}), [], 'without a wish it shows nothing')
    assert.deepEqual(shows({ from: '@shop.com' }), ['Winter sale', 'Your invoice'])
    assert.deepEqual(shows({ from: 'nora@shop.com, tim@example.com' }), ['Lunch', 'Your invoice'])
    assert.deepEqual(shows({ words: 'invoice, receipt' }), ['Lunch', 'Your invoice'])
    assert.deepEqual(shows({ from: '@shop.com', words: 'invoice' }), ['Your invoice'])
    assert.deepEqual(shows({ all: false, from: 'eve', words: 'invoice' }), [
      'Hello',
      'Your invoice',
    ])
    assert.deepEqual(shows({ from: '@shop.com', never: 'sale' }), ['Your invoice'])
    assert.deepEqual(shows({ from: '@shop.com', never: 'nora' }), ['Winter sale'])
    assert.deepEqual(shows({ from: '@example.com', days: 30 }), ['Lunch'])
    assert.deepEqual(shows({ from: '@example.com', unread: true }), ['Old'])
    assert.deepEqual(shows({ words: '") OR (x' }), [], 'nothing breaks out of the search')
    const view = { kind: 'custom' as const, want: { ...ANY, from: '@shop.com' } }
    assert.equal(one.api.unreadIn(one.id, view), 2)
    assert.equal(one.api.readAll(one.id, view), 2)
    assert.equal(one.api.unreadIn(0, view), 0)
  } finally {
    await one.stop()
  }
})

test('the page sees the same mails in it as the engine', () => {
  const mail = {
    from: 'Nora',
    address: 'nora@shop.com',
    to: 'me@example.com',
    subject: 'Your invoice',
    text: 'Hi',
    kind: 'important' as const,
    label: 2,
    unread: true,
    starred: false,
    files: false,
    at: Date.now(),
  }
  const fits = (want: Partial<Wanted>) => fitsWanted({ ...ANY, ...want }, mail)
  assert.ok(!fits({}))
  assert.ok(fits({ from: '@shop.com' }))
  assert.ok(!fits({ from: '@op.com' }))
  assert.ok(!fits({ from: 'ora@shop.com' }))
  assert.ok(fits({ from: 'nor', words: 'bill, invoice', label: 2, unread: true }))
  assert.ok(!fits({ from: 'nor', starred: true }))
  assert.ok(fits({ all: false, from: 'nor', starred: true }))
  assert.ok(!fits({ kinds: ['news', 'other'] }))
  assert.ok(!fits({ from: 'nor', never: 'invoice' }))
})
