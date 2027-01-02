// The phone and the computer, with everything in between being real connections.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { fetchAll, placeIn, seal, unseal } from '../src/data/sync.ts'
import { phone } from './platform.mjs'

// Until it is in the desktop app, the computer’s half can be given with KENI_PHONE_TS.
const own = process.env.KENI_PHONE_TS ?? join(import.meta.dirname, '../../src/engine/phone.ts')
const skip = existsSync(own) ? false : 'the desktop app doesn’t have its half yet'
const computer = skip ? null : await import(pathToFileURL(own).href)
const random = (count) => new Uint8Array(randomBytes(count))
const ALL = { v: 1, accounts: [{ email: 'leni@keni.test', name: 'Léni 🌿' }], settings: { theme: 'dark' } }

const waits = async (more = {}) => {
  const said = []
  const it = await computer.waitForPhone({
    hosts: ['127.0.0.1'],
    give: async () => ALL,
    done: (device) => said.push(device),
    ...more,
  })
  return { ...it, said }
}

test('only reads codes of Keni Mail that lead into the same network', () => {
  const key = randomBytes(32).toString('base64url')
  const code = (more) => placeIn(`keni-mail://sync?v=1&p=4000&k=${key}&h=${more}`)
  assert.deepEqual(code('192.168.1.5,10.0.0.2').hosts, ['192.168.1.5', '10.0.0.2'])
  assert.deepEqual(Buffer.from(code('192.168.1.5').key).toString('base64url'), key)
  assert.equal(code('8.8.8.8'), null)
  assert.equal(code('192.168.evil.com'), null)
  assert.equal(placeIn('https://keni.app'), null)
  assert.equal(placeIn('keni-mail://sync?v=1&p=4000&k=abc&h=10.0.0.1'), null)
})

test('hands everything over once', { skip }, async () => {
  const it = await waits()
  const place = placeIn(it.link)
  const { wire } = phone()
  assert.deepEqual(await fetchAll(wire, place, 'Leni’s phone', random), { accounts: ALL.accounts, settings: ALL.settings })
  assert.deepEqual(it.said, ['Leni’s phone'])
  await assert.rejects(fetchAll(wire, place, 'Second', random), /reached|used/)
})

test('a no on the computer ends it, and the phone says so', { skip }, async () => {
  let asked = ''
  const it = await waits({ give: async (device) => ((asked = device), null) })
  const place = placeIn(it.link)
  let there = 0
  await assert.rejects(
    fetchAll(phone().wire, place, 'Phone', random, () => there++),
    /said no/,
  )
  assert.equal(asked, 'Phone')
  assert.equal(there, 1)
  assert.deepEqual(it.said, [null])
  await assert.rejects(fetchAll(phone().wire, place, 'Phone', random))
})

test('a big mailbox list comes in one piece', { skip }, async () => {
  const accounts = Array.from({ length: 40 }, (_, n) => ({ email: `a${n}@keni.test`, secret: { refreshToken: 'x'.repeat(3000) } }))
  const it = await waits({ give: async () => ({ v: 1, accounts, settings: {} }) })
  const got = await fetchAll(phone().wire, placeIn(it.link), 'Phone', random)
  assert.equal(got.accounts.length, 40)
})

test('stops after too many wrong keys, and gives nothing away', { skip }, async () => {
  let asked = 0
  const it = await waits({ give: async () => (asked++, ALL) })
  const place = placeIn(it.link)
  for (let n = 0; n < 5; n++)
    await assert.rejects(fetchAll(phone().wire, { ...place, key: random(32) }, 'Thief', random), /too old/)
  await assert.rejects(fetchAll(phone().wire, place, 'Phone', random))
  assert.equal(asked, 0)
  assert.deepEqual(it.said, [null])
})

test('an answer can’t be used as a question', { skip }, () => {
  const key = randomBytes(32)
  assert.deepEqual(computer.unseal(key, 'phone', seal(key, 'phone', { a: 1 }, random(12))), { a: 1 })
  assert.deepEqual(unseal(key, 'computer', computer.seal(key, 'computer', { b: 2 })), { b: 2 })
  assert.throws(() => computer.unseal(key, 'phone', seal(key, 'computer', {}, random(12))))
})
