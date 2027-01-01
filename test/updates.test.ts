import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { merged, OURS } from '../design/updates.ts'

const one = (day: string, title = day) => ({ day, title, text: '', points: [] })

test('the website adds newer updates and has the last word on a day', () => {
  const all = merged([one('2027-01-04', 'ours')], [one('2027-01-04', 'theirs'), one('2027-02-01')])
  assert.deepEqual(
    all.map(({ title }) => title),
    ['2027-02-01', 'theirs'],
  )
})

test('the first update has the same day in the app and on the website', () => {
  const facts = readFileSync(new URL('../website/src/components/facts.ts', import.meta.url), 'utf8')
  assert.equal(/launch: "([\d-]+)"/.exec(facts)?.[1], OURS.at(-1)!.day)
})
