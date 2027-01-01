import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import type { EngineEvent, ThreadRow } from '../src/shared/types.ts'
import { startImap, startSmtp, type Seed } from './servers.ts'

const ME = 'leni@keni.test'
const PASS = 'test-password'
const DAY = 1440
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000)

async function until(check: () => unknown, label: string, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  assert.fail(`Timed out: ${label}`)
}

async function start(INBOX: Seed[], Sent: Seed[] = []) {
  const imap = await startImap(ME, PASS, { INBOX, Sent })
  const smtp = await startSmtp(ME, PASS)
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const events: EngineEvent[] = []
  const engine = await createEngine({
    shop: FREE,
    dir,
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
  const needs = () => api.threads(id, { kind: 'needs' }, 50).rows
  const inbox = () => api.threads(id, { kind: 'role', role: 'inbox' }, 50).rows
  return {
    api,
    id,
    imap,
    events,
    needs,
    inbox,
    find: (rows: ThreadRow[], subject: string) => rows.find((row) => row.subject === subject),
    async stop() {
      await engine.close()
      await Promise.all([imap.stop(), smtp.stop()])
      await rm(dir, { recursive: true, force: true })
    },
  }
}

const person = (name: string, subject: string, text: string, at: number): Seed => ({
  from: [name, `${name.toLowerCase()}@example.com`],
  subject,
  text,
  at: ago(at),
})

test('“Needs you” shows questions, most urgent first, until they are done', async () => {
  const one = await start([
    person('Nora', 'Dinner', 'Are you free on Friday?', 10),
    person('Theo', 'Contract', 'Could you sign this by tomorrow? It is one page.', 600),
    person('Ida', 'Notes', 'Here is what we said. See you soon.', 20),
    {
      ...person('Shop', 'Did you like it?', 'Tell us what you think?', 5),
      from: ['Shop', 'no-reply@shop.example'],
      headers: { 'List-Unsubscribe': '<https://shop.example/u>' },
    },
  ])
  try {
    await until(() => one.needs().length === 2, 'both questions')
    assert.deepEqual(
      one.needs().map((row) => [row.subject, row.task?.high, row.task?.why]),
      [
        ['Contract', true, 'Could you sign this by tomorrow?'],
        ['Dinner', false, 'Are you free on Friday?'],
      ],
    )
    assert.equal(one.api.counts(one.id).unread['needs'], 2)

    const [contract, dinner] = one.needs()
    const undo = one.api.finish([contract!.id])
    assert.equal(one.needs().length, 1)
    assert.ok(one.find(one.inbox(), 'Contract'), 'done mail stays in the inbox')
    one.api.undo(undo)
    assert.equal(one.needs().length, 2)

    const archived = one.api.act([dinner!.id], 'archive')
    assert.equal(one.find(one.needs(), 'Dinner'), undefined)
    one.api.undo(archived)
    await until(() => one.find(one.needs(), 'Dinner'), 'undo brings it back')
  } finally {
    await one.stop()
  }
})

test('the sidebar sorts what needs you, what waits, what sleeps and what is done', async () => {
  const one = await start([
    person('Nora', 'Dinner', 'Are you free on Friday?', 10),
    person('Theo', 'Contract', 'Could you sign this by tomorrow? It is one page.', 600),
    person('Ida', 'Lamp', 'Do you still want the lamp?', 30),
  ])
  try {
    await until(() => one.needs().length === 3, 'all questions')
    const { api, id } = one
    const names = () => {
      const { needs, waits, snoozed, done } = api.shelves(id)
      return [needs, waits, snoozed, done].map((rows) => rows.map((row) => row.subject))
    }
    const [contract, dinner, lamp] = one.needs()
    assert.deepEqual(names(), [['Contract', 'Dinner', 'Lamp'], [], [], []])
    assert.deepEqual(api.shelves(0).needs.length, 3, 'all accounts together')

    const undo = api.finish([contract!.id])
    api.snooze([lamp!.id], Date.now() + 86_400_000)
    assert.deepEqual(names(), [['Dinner'], [], ['Lamp'], ['Contract']])

    api.undo(undo)
    assert.deepEqual(names(), [['Contract', 'Dinner'], [], ['Lamp'], []])

    api.finish([contract!.id, dinner!.id])
    assert.deepEqual(names()[0], [])
    assert.equal(names()[3]!.length, 2)
    api.reopen([dinner!.id])
    assert.deepEqual(names(), [['Dinner'], [], ['Lamp'], ['Contract']])

    api.act([contract!.id], 'trash')
    assert.deepEqual(names()[3], [], 'nothing from the trash')
  } finally {
    await one.stop()
  }
})

test('a sent mail comes back when nobody answers', async () => {
  const mine = (to: string, subject: string, text: string, days: number): Seed => ({
    from: ['Leni', ME],
    to,
    subject,
    text,
    at: ago(days * DAY),
    id: `<${subject.toLowerCase()}@keni.test>`,
    flags: ['\\Seen'],
  })
  const one = await start(
    [person('Theo', 'Other things', 'I saw it, more soon.', DAY)],
    [
      mine('"Hanna Vogt" <hanna@example.com>', 'Paper', 'Hi Hanna,\n\ncan you send samples?', 5),
      mine('jonas@example.com', 'Room', 'Is the room still free?', 1),
      mine('theo@example.com', 'Lids', 'Which lid do you want?', 4),
      mine('ida@example.com', 'Thanks', 'Got it, thank you.', 6),
      mine('no-reply@shop.example', 'Order', 'Where is my order?', 6),
    ],
  )
  try {
    await until(() => one.needs().length > 0, 'the unanswered mail')
    assert.deepEqual(
      one.needs().map((row) => [row.subject, row.task?.kind, row.task?.high]),
      [['Paper', 'follow', true]],
    )
    const { id: paper } = one.needs()[0]!
    const thread = await one.api.thread(one.id, paper)
    assert.match(thread?.nudge ?? '', /^Hi Hanna,\n\njust checking in/)

    const sent = one.api.threads(one.id, { kind: 'role', role: 'sent' }, 50).rows
    const room = await one.api.thread(one.id, one.find(sent, 'Room')!.id)
    assert.equal(room?.task?.kind, 'wait')

    one.api.expect(paper, Date.now() + 60_000)
    assert.equal(one.needs().length, 0)
    one.api.expect(paper, -1)
    assert.equal((await one.api.thread(one.id, paper))?.task, null)
    one.api.expect(paper, 0)
    assert.equal(one.needs().length, 1)

    await one.api.setSettings({ followDays: 0 })
    assert.equal(one.needs().length, 0)
    await one.api.setSettings({ followDays: 3 })

    await one.imap.deliver({
      ...person('Hanna', 'Re: Paper', 'They are in the mail.', 0),
      id: '<answer@example.com>',
      parents: ['<paper@keni.test>'],
    })
    await until(() => one.needs().length === 0, 'an answer ends the wait')
  } finally {
    await one.stop()
  }
})

test('mail is labeled by itself and learns from you', async () => {
  const machine = (
    subject: string,
    text: string,
    at: number,
    from = 'pay@cloud.example',
  ): Seed => ({
    from: ['Cloud', from],
    subject,
    text,
    at: ago(at),
    headers: { 'Auto-Submitted': 'auto-generated' },
  })
  const one = await start([
    machine('Your invoice for May', 'Total 9 euro.', 10),
    machine('Your invoice for April', 'Total 9 euro.', 100),
    machine('Your invoice for the car', 'Total 90 euro.', 50, 'pay@garage.example'),
    person('Vera', 'About the flat', 'The landlord comes on Monday.', 30),
  ])
  const labelOf = (subject: string) => {
    const at = one.find(one.inbox(), subject)?.label ?? 0
    return one.api.labels().find((label) => label.id === at)?.name ?? ''
  }
  try {
    await until(() => labelOf('Your invoice for May') === 'Bill', 'the first label')
    assert.equal(labelOf('About the flat'), '')

    const home = one.api.saveLabel({
      name: 'Home',
      color: 'pink',
      about: 'landlord, rent',
      on: true,
    })
    await until(() => labelOf('About the flat') === 'Home', 'own labels go through old mail')
    assert.deepEqual(
      one.api.threads(one.id, { kind: 'label', id: home }, 10).rows.map((row) => row.subject),
      ['About the flat'],
    )

    one.api.setLabel([one.find(one.inbox(), 'Your invoice for May')!.id], home)
    assert.equal(labelOf('Your invoice for May'), 'Home')
    assert.equal(labelOf('Your invoice for April'), 'Home', 'the same sender follows')
    assert.equal(labelOf('Your invoice for the car'), 'Bill', 'other senders do not')
    await one.imap.deliver(machine('Your invoice for June', 'Total 9 euro.', 0))
    await until(() => labelOf('Your invoice for June') === 'Home', 'new mail knows it too')

    const may = one.find(one.inbox(), 'Your invoice for May')!.id
    one.api.setLabel([may], one.api.labels().find((label) => label.name === 'Bill')!.id)
    assert.equal(labelOf('Your invoice for April'), 'Bill', 'taking it back')
    await one.imap.deliver(machine('Your invoice for July', 'Total 9 euro.', 0))
    await until(() => labelOf('Your invoice for July') === 'Bill', 'forgets it for new mail')
    one.api.setLabel([may], home)

    one.api.removeLabel(home)
    await until(() => labelOf('Your invoice for April') === 'Bill', 'and back again')
  } finally {
    await one.stop()
  }
})

test('delivery mail hides until the parcel comes and is tidied up after', async () => {
  const shop = (subject: string, text: string): Seed => ({
    from: ['Store', 'orders@store.example'],
    subject,
    text: `Order 302-5518274-1190327. ${text}`,
    at: new Date(),
    headers: { 'Auto-Submitted': 'auto-generated' },
  })
  const one = await start([person('Nora', 'Hello', 'Hi there.', 10)])
  const back = (subject: string) => {
    const rows = one.api.threads(one.id, { kind: 'snoozed' }, 50).rows
    const at = one.find(rows, subject)?.snoozed
    return at ? new Date(at).toDateString() : ''
  }
  const day = (plus: number) => {
    const at = new Date()
    return new Date(at.getFullYear(), at.getMonth(), at.getDate() + plus).toDateString()
  }
  try {
    await one.imap.deliver(shop('Your order has shipped', 'Arriving in 3 days.'))
    await until(() => back('Your order has shipped') === day(3), 'hidden until it comes')

    await one.imap.deliver(shop('Your delivery is delayed', 'It now arrives in 6 days.'))
    await until(() => back('Your delivery is delayed') === day(6), 'the new day')
    assert.equal(back('Your order has shipped'), day(6), 'the first mail moves along')

    await one.imap.deliver(shop('Delivered: your order', 'It was delivered to your door.'))
    await until(() => one.find(one.inbox(), 'Delivered: your order'), 'the last mail shows')
    const did = () =>
      one.events.findLast((event) => event.type === 'did' && event.text.startsWith('Delivered'))
    await until(did, 'it says so')
    assert.equal(back('Your order has shipped'), '')
    assert.deepEqual(
      one.inbox().map((row) => row.subject),
      ['Delivered: your order', 'Hello'],
    )
    const said = did()
    assert.ok(said?.type === 'did' && said.undo)
    one.api.undoAi(said.undo)
    await until(() => one.inbox().length === 4, 'undo brings them back')
  } finally {
    await one.stop()
  }
})

test('what needs you is found again after every change, although it is kept for a moment', async () => {
  const one = await start([person('Nora', 'Dinner', 'Are you free on Friday?', 10)])
  try {
    await until(() => one.needs().length === 1, 'the question')
    const { api, id } = one
    const [dinner] = one.needs()
    for (let round = 0; round < 3; round++) {
      const undo = api.finish([dinner!.id])
      assert.equal(api.counts(id).unread['needs'], 0)
      assert.equal(api.shelves(id).needs.length, 0)
      assert.equal(api.shelves(0).needs.length, 0)
      api.undo(undo)
      assert.equal(api.shelves(id).needs.length, 1)
      assert.equal(api.counts(id).unread['needs'], 1)
    }
  } finally {
    await one.stop()
  }
})
