// What the screens ask for, answered by the real engine: the same way as in the app.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { startImap, startSmtp } from '../../test/servers.ts'
import { core } from './core.mjs'
import { ANY, boxIcon, customsFrom } from '../src/data/custom.ts'
import { letterIn } from '../src/data/mailto.ts'
import { liveSource } from '../src/data/live.ts'
import { phone } from './platform.mjs'

const ME = 'leni@keni.test'
const PASS = 'test-password'
const ago = (minutes) => new Date(Date.now() - minutes * 60_000)
const NORA = ['Nora', 'nora@example.com']
const mail = (subject, at, more = {}) => ({ from: NORA, subject, text: `About ${subject}.`, at: ago(at), ...more })

async function until(check, label, ms = 6000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const found = await check()
    if (found) return found
    await new Promise((done) => setTimeout(done, 25))
  }
  assert.fail(`Timed out: ${label}`)
}

async function setup(boxes, options) {
  const imap = await startImap(ME, PASS, boxes, options)
  const smtp = await startSmtp(ME, PASS)
  const dir = (await mkdtemp(join(tmpdir(), 'keni-live-'))).replaceAll('\\', '/')
  const platform = phone()
  const source = liveSource(async () => ({
    core,
    given: {
      platform,
      dir,
      encrypt: async (text) => Buffer.from(text).toString('base64'),
      decrypt: async (text) => Buffer.from(text, 'base64').toString(),
      openPath: async () => {},
    },
    openUrl: () => {},
    uri: (path) => `file://${path}`,
    folder: (name) => `${dir}/${name}`,
    async carry(uri, folder, name) {
      const path = `${dir}/out/${folder}/${name}`
      platform.files.folder(`${dir}/out/${folder}`)
      await platform.files.copy(uri.replace('file://', ''), path)
      return { path, size: platform.files.size(path) }
    },
    fetchPicture: async () => '',
    keep: async () => true,
  }))
  const id = await source.addAccount({
    provider: 'other',
    email: ME,
    name: 'Leni',
    password: PASS,
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
  })
  await until(async () => (await source.accounts())[0].state === 'ready', 'sync')
  return { imap, smtp, dir, source, id, rows: async (view = 'inbox', sort = 'all') => (await source.list(0, view, sort, 50)).rows }
}
// The engine has open connections and no end of its own here.
test.after(() => setTimeout(() => process.exit(), 50))

test('lists, mailboxes, answers and drafts', async () => {
  const { imap, smtp, dir, source, id, rows } = await setup({
    INBOX: [
      mail('Dinner on Friday', 40, { text: 'Hi Leni,\n\ncan you come on Friday at seven?\n\nNora', id: '<dinner@example.com>' }),
      mail('Your code', 2, { from: ['Shop', 'no-reply@shop.example'], text: 'Your code is 482913. It works for ten minutes.' }),
      mail('Plan', 20, { files: [{ filename: 'plan.txt', content: 'the plan' }] }),
    ],
  })
  await until(async () => (await rows()).every((one) => one.snippet), 'texts')
  const list = await rows()
  assert.equal(list.length, 3)
  assert.equal(list.find((one) => one.subject === 'Your code').code, '482913')

  const dinner = list.find((one) => one.subject === 'Dinner on Friday')
  const { needs } = await source.shelves(0)
  assert.equal(needs[0]?.id, dinner.id)
  assert.match(needs[0].task.asks, /Friday at seven\?/)
  assert.equal((await source.counts(0)).needs, 1)

  // A mailbox of one's own, and a mail that goes there and back.
  const box = await source.addBox(id, 'Trips')
  assert.ok(imap.has('Trips'))
  const back = await source.move([dinner.id], box)
  await until(() => imap.count('Trips') === 1, 'moved on the server')
  assert.equal((await rows(`box:${box}`))[0].subject, 'Dinner on Friday')
  await back()
  await until(() => imap.count('Trips') === 0, 'back on the server')
  await source.renameBox(box, 'Travel')
  assert.ok(imap.has('Travel'))
  await source.removeBox(box)
  assert.ok(!imap.has('Travel'))

  // An answer keeps its place in the conversation, also after it was a draft for a while.
  const thread = await source.thread(dinner.id)
  const letter = { id: 'a1', accountId: id, to: [], cc: [], bcc: [], subject: '', text: '', signature: '', quote: null, files: [], threadId: '', updated: 0, leaves: 0, ...(await source.answer(thread, 'reply')) }
  letter.id = 'a1'
  assert.deepEqual(letter.to.map((one) => one.address), ['nora@example.com'])
  assert.equal(letter.subject, 'Re: Dinner on Friday')
  assert.match(letter.quote.text, /Friday at seven/)
  const path = join(dir, 'photo.jpg')
  await writeFile(path, 'not really a photo')
  await source.save({ ...letter, text: 'Yes & gladly <3\n\nSee you', files: [{ name: 'photo.jpg', uri: `file://${path.replaceAll('\\', '/')}`, size: 18, type: 'image/jpeg' }] })
  const draft = await source.draft('a1')
  assert.equal(draft.text, 'Yes & gladly <3\n\nSee you')
  assert.equal((await rows('drafts')).length, 1)

  // Taken back first, then really sent.
  await source.send(draft, Date.now() + 60_000)
  await source.unsend('a1')
  assert.equal(smtp.received.length, 0)
  await source.send(draft)
  const [out] = await until(() => smtp.received.length && smtp.received, 'sent')
  assert.match(out.raw, /In-Reply-To: <dinner@example\.com>/i)
  assert.match(out.raw, /photo\.jpg/)
  assert.match(out.raw, /Nora wrote|lm-quote/)
  await until(async () => !(await rows('drafts')).length, 'no draft anymore')
  await until(async () => (await source.thread(dinner.id)).messages.length === 2, 'in the conversation')
  assert.equal((await source.shelves(0)).needs.length, 0)

  // Files, and blocking.
  const plan = await source.thread(list.find((one) => one.subject === 'Plan').id)
  const uri = await source.file(plan.messages[0].attachments[0])
  assert.equal(uri, await source.file(plan.messages[0].attachments[0]))
  const notes = []
  source.notes((one) => notes.push(one))
  await source.block(id, 'no-reply@shop.example', true)
  await until(() => imap.count('Spam') === 1, 'blocked mail in Spam')
  assert.match(notes[0].text, /Blocked/)
  await source.empty(0, 'junk')
  await until(() => imap.count('Spam') === 0, 'spam is gone')
  await rm(dir, { recursive: true, force: true }).catch(() => {})
})

test('many mails: older ones come while one scrolls', async () => {
  const INBOX = Array.from({ length: 700 }, (_, n) =>
    mail(`Mail ${n}`, n + 1, { from: [`Person ${n % 90}`, `p${n % 90}@example.com`], text: `Text number ${n}. `.repeat(30) }),
  )
  const { source, dir } = await setup({ INBOX })
  let limit = 50
  let page = await source.list(0, 'inbox', 'all', limit)
  assert.ok(page.rows.length >= 40)
  assert.ok(page.more)
  while (page.more && limit < 1500) {
    if (page.rows.length < limit - 5) await source.older(0, 'inbox')
    limit += 50
    page = await source.list(0, 'inbox', 'all', limit)
  }
  assert.equal(page.rows.length, 700)
  const took = {}
  for (const [name, run] of Object.entries({
    list: () => source.list(0, 'inbox', 'all', 50),
    shelves: () => source.shelves(0),
    counts: () => source.counts(0),
    accounts: () => source.accounts(),
    search: () => source.search(0, 'number 412'),
    thread: () => source.thread(page.rows[5].id),
  })) {
    const start = performance.now()
    for (let n = 0; n < 5; n++) await run()
    took[name] = `${((performance.now() - start) / 5).toFixed(1)} ms`
  }
  console.log(took)
  await rm(dir, { recursive: true, force: true }).catch(() => {})
})

// Gmail and others offer to pack everything that goes over the line, right after somebody signed in. They also have
// more to say than a small server, and all of that has to work with what a phone has.
test('a server that offers as much as Gmail', async () => {
  const { imap, rows, source } = await setup(
    { INBOX: [mail('Dinner on Friday', 40), mail('Plan', 20, { files: [{ filename: 'plan.txt', content: 'the plan' }] })] },
    {
      gmail: true,
      plugins: [
        'ID', 'IDLE', 'MOVE', 'UIDPLUS', 'ENABLE', 'CONDSTORE', 'SPECIAL-USE', 'NAMESPACE', 'UNSELECT', 'LITERALPLUS',
        'ESEARCH', 'UTF8=ACCEPT', 'LIST-EXTENDED', 'LIST-STATUS', 'QUOTA', 'SASL-IR', 'X-GM-EXT-1', 'COMPRESS',
      ],
    },
  )
  assert.ok(imap.server.capabilities['COMPRESS=DEFLATE'], 'the server offers it')
  await until(async () => (await rows()).length === 2, 'both mails')
  const plan = (await rows()).find((one) => one.subject === 'Plan')
  const thread = await source.thread(plan.id)
  assert.match(await source.file(thread.messages[0].attachments[0]), /plan\.txt$/)
  await imap.deliver(mail('Just now', 0))
  await until(async () => (await rows()).length === 3, 'a new one comes by itself')
})

test('a mailbox that shows what somebody wants to see', async () => {
  const { source, rows } = await setup({
    INBOX: [
      mail('Dinner on Friday', 40),
      mail('Invoice 12', 30, { from: ['Shop', 'billing@shop.example'] }),
      mail('Sale', 20, { from: ['Shop', 'ads@shop.example'] }),
    ],
  })
  await until(async () => (await rows()).length === 3, 'all mails')
  const want = { ...ANY, from: '@shop.example', never: 'sale' }
  const { total, rows: some } = await source.peek(want)
  assert.equal(total, 1)
  assert.equal(some[0].subject, 'Invoice 12')
  source.wants([{ id: 4, name: 'Shop', icon: 'cart', want }])
  assert.deepEqual((await rows('want:4')).map((one) => one.subject), ['Invoice 12'])
  const undo = await source.act([some[0].id], 'star')
  await until(async () => (await rows('starred')).length === 1, 'the star')
  await undo()
  await until(async () => !(await rows('starred')).length, 'no star')
})

test('what comes from outside: links to addresses, and mailboxes from the computer', () => {
  const one = letterIn('mailto:ida@example.com,not-one?subject=Hi%20there&body=A%0D%0AB&cc=nora@example.com&attach=/data/secret')
  assert.deepEqual(one, {
    to: [{ name: '', address: 'ida@example.com' }],
    cc: [{ name: '', address: 'nora@example.com' }],
    bcc: [],
    subject: 'Hi there',
    text: 'A\nB',
  })
  assert.equal(letterIn('https://example.com'), null)
  assert.equal(letterIn('mailto:%E0%A4%A?subject=%').subject, '%')
  const from = customsFrom({ customs: [
    { id: 1, name: 'Shop', icon: 'starred', want: { from: '@shop.example' } },
    { id: 2, name: 'Only a label', icon: 'tag', want: { ...ANY, label: 3 } },
    'nonsense',
  ] })
  assert.deepEqual(from.map((each) => each.name), ['Shop'])
  assert.equal(from[0].want.where, 'inbox')
  assert.equal(boxIcon('starred'), 'star')
})
