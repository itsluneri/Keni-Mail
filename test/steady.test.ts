import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { blankDraft } from '../src/shared/draft.ts'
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
