// What a notification says about a mail. Others can read it too, so it must never be the whole mail.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { line, toldOf } from '../src/data/told.ts'

const LONG = 'Hi Leni, can you come to dinner on Friday? '.repeat(40)
const ROW = { sender: 'Nora Lind', subject: 'Dinner on Friday?', snippet: LONG, code: '', verdict: 'ok' }

test('Who, what about, and one short line', () => {
  assert.deepEqual(toldOf(ROW), {
    title: 'Nora Lind',
    body: 'Dinner on Friday?\nHi Leni, can you come to dinner on Friday…',
  })
  assert.deepEqual(toldOf({ ...ROW, snippet: 'See you!' }).body, 'Dinner on Friday?\nSee you!')
  assert.deepEqual(toldOf({ ...ROW, snippet: '' }).body, 'Dinner on Friday?')
})

test('Nothing in it can make it longer', () => {
  for (const nasty of ['a\n\n\n'.repeat(300), 'x'.repeat(5000), '\u200b\u034f \u00ad'.repeat(900) + 'Sale', '😀'.repeat(400)]) {
    const { title, body } = toldOf({ ...ROW, sender: nasty, subject: nasty, snippet: nasty })
    assert.ok([...title].length <= 44 && !title.includes('\n'))
    assert.ok(body.split('\n').length <= 2)
    assert.ok([...body].length <= 125, body)
    assert.ok(body.isWellFormed())
  }
  assert.equal(line('\u200b\u034f  Sale'), 'Sale')
})

test('No text at all of a mail Keni warns about', () => {
  for (const verdict of ['danger', 'spam']) {
    const { body } = toldOf({ ...ROW, verdict, code: '123456' })
    assert.ok(!body.includes('Leni') && !body.includes('123'))
    assert.match(body, /careful|spam/)
  }
})

test('A code stays on top, without the mail', () =>
  assert.deepEqual(toldOf({ ...ROW, code: '482913' }), { title: '482 913 is your code', body: 'Nora Lind' }))
