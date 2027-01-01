import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import { blankDraft } from '../src/shared/draft.ts'
import { blankRule, type Rule } from '../src/shared/rules.ts'
import type { Draft, EngineEvent } from '../src/shared/types.ts'
import { startImap, startSmtp, type Boxes, type Seed } from './servers.ts'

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

const mail = (subject: string, at: number, more: Partial<Seed> = {}): Seed => ({
  from: ['Nora', 'nora@example.com'],
  subject,
  text: `About ${subject}.`,
  at: ago(at),
  ...more,
})

async function start(boxes: Boxes) {
  const imap = await startImap(ME, PASS, boxes)
  let smtp = await startSmtp(ME, PASS)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const open = () =>
    createEngine({
      shop: FREE,
      dir,
      encrypt: async (text) => Buffer.from(text).toString('base64'),
      decrypt: async (text) => Buffer.from(text, 'base64').toString(),
      openExternal: () => {},
      openPath: async () => {},
      emit: (event) => events.push(event),
    })
  let engine = await open()
  const id = await engine.api.addAccount({
    email: ME,
    name: 'Leni',
    provider: 'custom',
    username: ME,
    password: PASS,
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
  })
  const ready = () => until(() => engine.api.accounts()[0]?.state === 'ready', 'sync')
  await ready()
  const { port } = smtp
  return {
    id,
    imap,
    events,
    api: () => engine.api,
    store: () => engine.store,
    smtp: () => smtp,
    rows: (role: 'inbox' | 'junk' | 'archive' | 'drafts') =>
      engine.api.threads(id, { kind: 'role', role }, 50).rows,
    draft: (patch: Partial<Draft>) =>
      engine.api.saveDraft(
        blankDraft(
          { id, email: ME, signature: '' },
          {
            to: [{ name: 'Nora', address: 'nora@example.com' }],
            subject: 'Hello',
            html: '<div>Hi</div>',
            ...patch,
          },
        ),
      ),
    async noInternet() {
      await smtp.stop()
    },
    async internet() {
      smtp = await startSmtp(ME, PASS, port)
    },
    async reopen(meanwhile = async () => {}) {
      await engine.close()
      await meanwhile()
      engine = await open()
      await ready()
    },
    async stop() {
      await engine.close()
      await Promise.all([imap.stop(), smtp.stop()])
      await rm(dir, { recursive: true, force: true })
    },
  }
}

const sent = (events: EngineEvent[]) =>
  events.flatMap((event) => (event.type === 'sent' ? [event] : []))

test('without internet a mail waits and goes out by itself later', async () => {
  const one = await start({ INBOX: [mail('First', 5)] })
  try {
    await one.noInternet()
    one.draft({ id: 'late' })
    one.api().send('late', Date.now())
    await until(() => sent(one.events).length, 'the first try')
    const [first] = sent(one.events)
    assert.equal(first?.ok, false)
    assert.ok((first?.later ?? 0) > Date.now())
    assert.equal(one.api().draft('late')?.state, 'scheduled')

    await one.internet()
    one.store().setDraftState('late', 'scheduled', Date.now())
    one.api().send('late', Date.now())
    await until(() => one.smtp().received.length === 1, 'it goes out')
    await until(() => one.imap.count('Sent') === 1, 'copy in Sent')
    assert.equal(one.api().draft('late'), null)
  } finally {
    await one.stop()
  }
})

test('refused addresses are named, and Bcc stays in your own copy only', async () => {
  const one = await start({ INBOX: [mail('First', 5)] })
  const who = (address: string) => ({ name: '', address })
  try {
    one.draft({
      id: 'some',
      to: [who('nora@example.com'), who('gone@example.com')],
      bcc: [who('quiet@example.com')],
    })
    one.api().send('some', Date.now())
    await until(() => sent(one.events).length, 'it goes out')
    const [event] = sent(one.events)
    assert.equal(event?.ok, true)
    assert.match(event?.note ?? '', /not to gone@example\.com/)
    assert.doesNotMatch(one.smtp().received[0]!.raw, /quiet@example\.com/)
    await until(() => one.imap.count('Sent') === 1, 'copy in Sent')
    assert.match(one.imap.raws('Sent')[0]!, /^Bcc: quiet@example\.com/im)
  } finally {
    await one.stop()
  }
})

test('a full mailbox gives mail back and new mail still comes in', async () => {
  const one = await start({ INBOX: [mail('Stays', 5), mail('Other', 9)] })
  try {
    one.imap.refuseMoves(true)
    const row = one.rows('inbox').find((it) => it.subject === 'Stays')!
    one.api().act([row.id], 'archive')
    assert.equal(one.rows('inbox').length, 1)
    await until(() => one.rows('inbox').length === 2, 'it comes back')
    const said = one.events.findLast((event) => event.type === 'did')
    assert.match(said?.type === 'did' ? said.text : '', /couldn’t move to Archive/)
    await one.imap.deliver(mail('New', 0))
    await until(() => one.rows('inbox').some((it) => it.subject === 'New'), 'new mail')
    assert.equal(one.api().accounts()[0]?.state, 'ready')
  } finally {
    await one.stop()
  }
})

test('archived mail can come back later, and does after a restart', async () => {
  const one = await start({ INBOX: [mail('Now', 5)], Archive: [mail('Old', 90)] })
  try {
    const old = one.rows('archive')[0]!
    const undo = one.api().snooze([old.id], Date.now() + 60_000)
    assert.equal(one.rows('archive').length, 0)
    assert.equal(one.rows('inbox').length, 1, 'hidden for now')
    one.api().snooze([old.id], 0)
    one.api().undo(undo)
    await until(() => one.rows('archive').length === 1, 'undo puts it back')

    const now = one.rows('inbox')[0]!
    one.api().act([now.id], 'read')
    one.api().snooze([now.id], Date.now() + 400)
    one.events.length = 0
    await one.reopen(() => new Promise((resolve) => setTimeout(resolve, 600)))
    await until(() => one.rows('inbox')[0]?.unread, 'back and unread')
    const notes = one.events.filter((event) => event.type === 'notify')
    assert.equal(notes.length, 1)
  } finally {
    await one.stop()
  }
})

test('a draft from another device keeps its files and Bcc, and shows once', async () => {
  const one = await start({
    INBOX: [mail('Now', 5)],
    Drafts: [
      mail('Half done', 3, {
        from: ['Leni', ME],
        to: 'nora@example.com',
        headers: { Bcc: 'quiet@example.com' },
        flags: ['\\Draft'],
        files: [{ filename: 'plan.txt', content: 'the plan' }],
      }),
    ],
  })
  try {
    const [row] = one.rows('drafts')
    const found = await one.api().serverDraft(one.id, row!.id)
    assert.deepEqual(
      found?.message.attachments.map((file) => file.name),
      ['plan.txt'],
    )
    assert.ok(Array.isArray(found?.bcc))
    one.draft({ id: 'here', serverId: found!.message.id })
    assert.equal(one.rows('drafts').length, 0, 'the copy here is enough')
    one.api().deleteDraft('here')
    await until(() => one.imap.count('Trash') === 1, 'the other copy goes to Trash')
  } finally {
    await one.stop()
  }
})

const rule = (patch: Partial<Rule>) => blankRule({ from: 'nora@example.com', ...patch })
const named = (rows: { subject: string }[]) => rows.map((row) => row.subject).sort()
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

test('mails that go out together land in Sent once each', async () => {
  const one = await start({ INBOX: [mail('First', 5)] })
  try {
    for (const id of ['a', 'b', 'c']) one.draft({ id, subject: `Mail ${id}` })
    const at = Date.now() + 200
    for (const id of ['a', 'b', 'c']) one.api().send(id, at)
    await until(() => one.imap.count('Sent') >= 3, 'three copies')
    await pause(500)
    const copies = one.imap.raws('Sent').map((raw) => /^Subject: (.*)$/m.exec(raw)?.[1]?.trim())
    assert.deepEqual(copies.sort(), ['Mail a', 'Mail b', 'Mail c'])
  } finally {
    await one.stop()
  }
})

test('a server that refuses to search doesn’t empty the folder', async () => {
  const one = await start({ INBOX: [mail('First', 5), mail('Second', 9)] })
  try {
    const { server } = one.imap
    const real = server.getCommandHandler('UID SEARCH')
    let refused = 0
    server.setCommandHandler('UID SEARCH', (connection, parsed, data, done) => {
      if (refused) return real(connection, parsed, data, done)
      refused++
      const busy = [{ type: 'TEXT', value: 'Server busy' }]
      connection.send({ tag: parsed.tag, command: 'NO', attributes: busy }, 'NO', parsed, data)
      done()
    })
    one.events.length = 0
    one.api().sync(one.id)
    await until(() => refused, 'the refusal')
    await until(() => one.api().accounts()[0]?.state !== 'syncing', 'the end of the sync')
    assert.equal(one.rows('inbox').length, 2)
    one.api().sync(one.id)
    await until(() => one.api().accounts()[0]?.state === 'ready', 'the next sync')
    assert.equal(one.rows('inbox').length, 2)
    assert.ok(!one.events.some((event) => event.type === 'notify'), 'nothing is new')
  } finally {
    await one.stop()
  }
})

test('a rule for a folder that is gone doesn’t use the next folder', async () => {
  const one = await start({ INBOX: [mail('First', 5)] })
  try {
    const shop = await one.api().addFolder(one.id, 'Shopping')
    one.api().saveRule(rule({ subject: 'offer', move: `folder:${shop}` }))
    await one.api().removeFolder(shop)
    const next = await one.api().addFolder(one.id, 'Private')
    assert.notEqual(next, shop)
    await one.imap.deliver(mail('Offer', 0))
    one.api().sync(one.id)
    await until(() => one.rows('inbox').length === 2, 'it stays in the inbox')
    assert.equal(one.imap.count('Private'), 0)
  } finally {
    await one.stop()
  }
})

test('a category from a rule stays, also for people you write to', async () => {
  const one = await start({
    INBOX: [mail('Club night', 60)],
    Sent: [mail('Hi Nora', 90, { from: ['Leni', ME], to: 'nora@example.com' })],
  })
  try {
    const club = one.api().addGroup(one.id, 'Club', [])
    const id = one.api().saveRule(rule({ subject: 'club', category: `own:${club}` }))
    await one.api().runRule(id)
    assert.equal(one.rows('inbox')[0]?.category, `own:${club}`)
    one.store().promoteKnown(one.id)
    assert.equal(one.rows('inbox')[0]?.category, `own:${club}`)
    one.api().categorize(one.id, 'nora@example.com', 'news')
    assert.equal(one.rows('inbox')[0]?.category, 'news', 'what you do by hand counts more')
  } finally {
    await one.stop()
  }
})

test('saying goodbye to a newsletter doesn’t make it a contact', async () => {
  const deals = mail('Deals', 60, {
    from: ['Shop', 'info@shop.example'],
    headers: {
      'List-Unsubscribe': '<mailto:info@shop.example?subject=unsubscribe>',
      Precedence: 'bulk',
    },
  })
  const one = await start({ INBOX: [deals] })
  try {
    assert.equal(one.rows('inbox')[0]?.category, 'news')
    await one.api().leaveList(one.id, 'info@shop.example')
    await until(() => one.smtp().received.length === 1, 'the request')
    // Gmail and Outlook put everything that goes out into Sent by themselves.
    await one.imap.deliver(
      mail('unsubscribe', 0, { from: ['Leni', ME], to: 'info@shop.example' }),
      'Sent',
    )
    one.api().sync(one.id)
    await until(() => one.api().threads(one.id, { kind: 'role', role: 'sent' }, 9).rows[0], 'Sent')
    one.store().promoteKnown(one.id)
    assert.equal(one.rows('inbox')[0]?.category, 'news')
  } finally {
    await one.stop()
  }
})

test('an answer that joins two conversations keeps them muted', async () => {
  const one = await start({
    INBOX: [mail('Plan A', 60, { id: '<a@x>' }), mail('Plan B', 50, { id: '<b@x>' })],
  })
  try {
    const muted = one.rows('inbox').find((row) => row.subject === 'Plan B')
    one.api().mute([muted!.id], true)
    await until(() => one.imap.count('Archive') === 1, 'it leaves the inbox')
    one.events.length = 0
    await one.imap.deliver(mail('Re: Plan B', 0, { id: '<c@x>', parents: ['<a@x>', '<b@x>'] }))
    one.api().sync(one.id)
    await until(() => one.imap.count('Archive') >= 2, 'the answer follows it')
    assert.ok(!named(one.rows('inbox')).includes('Re: Plan B'))
    assert.ok(!one.events.some((event) => event.type === 'notify'))
  } finally {
    await one.stop()
  }
})

test('the same file can be asked for twice at once', async () => {
  const files = [{ filename: 'plan.txt', content: 'x'.repeat(200_000) }]
  const one = await start({ INBOX: [mail('Plan', 5, { files })] })
  try {
    const thread = one.api().thread(one.id, one.rows('inbox')[0]!.id)
    const { id } = thread!.messages[0]!.attachments[0]!
    const got = await Promise.all([one.api().preview(id), one.api().preview(id)])
    assert.deepEqual(
      got.map((it) => it.text.length),
      [200_000, 200_000],
    )
  } finally {
    await one.stop()
  }
})

test('people get an answer again when you are away again', async () => {
  const one = await start({ INBOX: [mail('First', 60)] })
  const answers = () => one.smtp().received.length
  const comes = async (subject: string) => {
    await one.imap.deliver(mail(subject, 0))
    one.api().sync(one.id)
    await until(() => named(one.rows('inbox')).includes(subject), subject)
  }
  try {
    const away = { on: true, from: Date.now() - 86_400_000, until: 0, subject: '', text: 'Away' }
    one.api().updateAccount(one.id, { away })
    await comes('In July')
    await until(() => answers() === 1, 'the first answer')
    one.api().updateAccount(one.id, { away: { ...away, text: 'Still away' } })
    await comes('Also in July')
    await pause(300)
    assert.equal(answers(), 1, 'once is enough')
    one.api().updateAccount(one.id, { away: { ...away, until: Date.now() - 1 } })
    one.api().updateAccount(one.id, { away: { ...away, from: Date.now() - 5000 } })
    await comes('In December')
    await until(() => answers() === 2, 'the second answer')
  } finally {
    await one.stop()
  }
})
