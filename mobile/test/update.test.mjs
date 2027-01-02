// New versions of the app: what is taken, what isn't, and when something is loaded.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { computerIn } from '../src/data/computer.ts'
import { BLANK, makeUpdater, newsIn } from '../src/data/update.ts'

const NEWS = {
  version: '0.1.5',
  code: 6,
  file: 'Keni-Mail-0.1.5.apk',
  size: 46_000_000,
  sha256: 'a'.repeat(64),
  notes: ['Faster'],
}
const HOUR = 3_600_000

function setup({ page = NEWS, code = 5, costs = false, wrong = '', near = null, memory = {} } = {}) {
  const is = { page, code, costs, wrong, near, memory: { ...BLANK, ...memory }, file: null, loads: 0, looks: 0, time: 100 * HOUR, states: [] }
  const updater = makeUpdater({
    device: {
      now: async () => ({ version: '', code: is.code }),
      async news() {
        is.looks++
        if (is.page instanceof Error) throw is.page
        return is.page
      },
      async near() {
        if (is.near instanceof Error) throw is.near
        return is.near
      },
      async load(news, near, tell) {
        is.loads++
        is.from = near ? 'computer' : 'page'
        tell(0.5)
        is.file = news.file
      },
      has: (news) => is.file === news.file,
      wrong: async () => is.wrong,
      clear: () => (is.file = null),
      costs: async () => is.costs,
    },
    memory: async () => is.memory,
    keep: async (next) => void (is.memory = next),
    tell: (update) => {
      is.update = update
      is.states.push(update.state)
    },
    clock: () => is.time,
  })
  return { is, updater }
}

test('Only takes what looks like it should', () => {
  assert.deepEqual(newsIn(NEWS), NEWS)
  for (const bad of [
    null,
    'text',
    { ...NEWS, file: '../../other.apk' },
    { ...NEWS, file: 'https://example.com/Keni-Mail-0.1.5.apk' },
    { ...NEWS, version: '0.1.5/..' },
    { ...NEWS, sha256: 'short' },
    { ...NEWS, size: 9e9 },
    { ...NEWS, code: '6' },
  ])
    assert.equal(newsIn(bad), null)
  assert.deepEqual(newsIn({ ...NEWS, notes: 'x' }).notes, [])
})

test('Loads a new version by itself, and only once', async () => {
  const { is, updater } = setup()
  await Promise.all([updater.look(), updater.look()])
  assert.deepEqual(is.states, ['loading', 'loading', 'ready'])
  assert.equal(is.update.next, '0.1.5')
  assert.equal(is.loads, 1)
  await updater.look()
  assert.equal(is.looks, 1)
  is.time += 5 * HOUR
  await updater.look()
  assert.deepEqual([is.looks, is.loads, is.update.state], [2, 1, 'ready'])
  assert.equal((await updater.take()).version, '0.1.5')
})

test('Waits for a tap where loading costs money', async () => {
  const { is, updater } = setup({ costs: true })
  await updater.look()
  assert.deepEqual([is.loads, is.update.state], [0, 'out'])
  await updater.load()
  assert.deepEqual([is.loads, is.update.state], [1, 'ready'])
})

test('Gets it later in the wifi, without asking the page again', async () => {
  const { is, updater } = setup({ costs: true })
  await updater.look()
  is.costs = false
  await updater.look()
  assert.deepEqual([is.looks, is.loads, is.update.state], [1, 1, 'ready'])
})

test('Throws away a file that isn’t ours', async () => {
  const { is, updater } = setup({ wrong: 'strange' })
  await updater.look()
  assert.deepEqual([is.file, is.memory.ready, is.update.state], [null, false, 'out'])
  is.wrong = ''
  await updater.load()
  is.wrong = 'broken'
  assert.equal(await updater.take(), null)
  assert.deepEqual([is.file, is.update.state], [null, 'out'])
})

test('Asks the page again after something went wrong', async () => {
  const { is, updater } = setup({ wrong: 'broken' })
  await updater.look()
  is.wrong = ''
  is.page = { ...NEWS, sha256: 'e'.repeat(64) }
  await updater.look()
  assert.deepEqual([is.looks, is.loads, is.memory.news.sha256[0], is.update.state], [2, 2, 'e', 'ready'])
})

test('Nothing new, no page yet, no network', async () => {
  for (const page of [null, { ...NEWS, code: 5 }]) {
    const { is, updater } = setup({ page })
    await updater.look(true)
    assert.deepEqual([is.update.state, is.loads], ['latest', 0])
  }
  const { is, updater } = setup({ page: new Error('offline') })
  await updater.look()
  assert.ok(!is.states.includes('failed'))
  assert.equal(is.memory.looked, 0)
  await updater.look(true)
  assert.equal(is.update.state, 'failed')
})

test('Cleans up after an update, and takes an even newer one', async () => {
  const { is, updater } = setup()
  await updater.look()
  is.page = { ...NEWS, version: '0.1.6', file: 'Keni-Mail-0.1.6.apk', code: 7, sha256: 'b'.repeat(64) }
  await updater.look(true)
  assert.deepEqual([is.update.next, is.update.state, is.file], ['0.1.6', 'ready', 'Keni-Mail-0.1.6.apk'])
  is.code = 7
  await updater.look()
  assert.deepEqual([is.update.state, is.file, is.memory.news, is.memory.ready], ['idle', null, null, false])
})

const NEAR = { ...NEWS, code: 8, sha256: 'c'.repeat(64) }

test('The computer is asked every time, and the newer one wins', async () => {
  const { is, updater } = setup({ near: NEAR })
  await updater.look()
  assert.deepEqual([is.from, is.memory.news.code, is.update.state], ['computer', 8, 'ready'])
  is.near = { ...NEAR, code: 9, sha256: 'd'.repeat(64) }
  await updater.look()
  assert.deepEqual([is.looks, is.loads, is.memory.news.code, is.update.state], [1, 2, 9, 'ready'])
  // It is off now. What came from it stays, until the page has something newer.
  is.near = new Error('off')
  is.time += 5 * HOUR
  await updater.look()
  assert.deepEqual([is.looks, is.loads, is.memory.news.code, is.update.state], [2, 2, 9, 'ready'])
  is.page = { ...NEWS, code: 10 }
  await updater.look(true)
  assert.deepEqual([is.from, is.loads, is.memory.news.code], ['page', 3, 10])
})

test('The computer alone is enough, and an older one there changes nothing', async () => {
  const { is, updater } = setup({ page: new Error('offline'), near: NEAR })
  await updater.look(true)
  assert.deepEqual([is.from, is.update.state], ['computer', 'ready'])
  const other = setup({ near: { ...NEAR, code: 5 } })
  await other.updater.look()
  assert.deepEqual([other.is.from, other.is.memory.news.code], ['page', 6])
})

test('Nothing flickers while the computer has nothing new', async () => {
  const { is, updater } = setup({ page: null, near: null })
  await updater.look(true)
  is.states = []
  await updater.look()
  await updater.look()
  assert.ok(is.states.every((one) => one === 'latest'))
})

test('The link only leads to a computer at home', () => {
  assert.deepEqual(computerIn('kenimail://computer?h=192.168.178.20&p=8090'), { host: '192.168.178.20', port: 8090 })
  for (const bad of [
    'kenimail://computer?h=8.8.8.8&p=80',
    'kenimail://computer?h=192.168.1.1.example.com&p=80',
    'kenimail://computer?h=192.168.1&p=80',
    'kenimail://computer?h=192.168.1.300&p=80',
    'kenimail://computer?h=10.0.0.1&p=99999',
    'mailto:nora@example.com',
  ])
    assert.equal(computerIn(bad), null)
})
