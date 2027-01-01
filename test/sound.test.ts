import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import { hears } from '../src/shared/notify.ts'

const ME = ['leni@keni.test', 'hello@keni.test']

test('a sound can be for some people only, or for all but some', () => {
  const now = (how: 'all' | 'only' | 'except', ...who: string[]) => ({
    sound: true,
    soundFor: { how, who },
  })
  assert.ok(hears(now('all', 'ida@mail.com'), 'x@y.com', ME))
  const only = now('only', 'ida@mail.com', '@shop.com')
  assert.ok(hears(only, 'Ida@Mail.com', ME))
  assert.ok(hears(only, 'orders@shop.com', ME))
  assert.ok(!hears(only, 'orders@bigshop.com', ME), 'only the whole domain counts')
  assert.ok(!hears(only, 'x@y.com', ME))
  assert.ok(hears(now('only', 'hello@keni.test'), 'x@y.com', ME), 'one of your own addresses')
  const except = now('except', '@shop.com')
  assert.ok(!hears(except, 'orders@shop.com', ME))
  assert.ok(hears(except, 'x@y.com', ME))
  assert.ok(!hears({ ...only, sound: false }, 'ida@mail.com', ME), 'off is off')
  assert.ok(!hears(now('only'), 'x@y.com', ME), 'nobody in the list is nobody')
})

test('labels keep their icon, and pictures are on until somebody turns them off', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'keni-mail-'))
  const start = () =>
    createEngine({
      shop: FREE,
      dir,
      encrypt: async (text) => text,
      decrypt: async (text) => text,
      openExternal: () => {},
      openPath: async () => {},
      emit: () => {},
    })
  const one = await start()
  assert.equal(one.api.settings().images, 'always')
  one.api.setSettings({ images: 'ask' })
  const look = { name: 'Garden', color: 'green', about: '', on: true } as const
  const id = one.api.saveLabel({ ...look, icon: 'leaf' })
  // Whoever changes something else, like an AI, leaves the icon alone.
  one.api.saveLabel({ ...look, id, color: 'blue' })
  await one.close()
  const two = await start()
  assert.equal(two.api.settings().images, 'ask')
  const label = two.api.labels().find((it) => it.id === id)
  assert.deepEqual([label?.icon, label?.color], ['leaf', 'blue'])
  two.api.saveLabel({ ...look, id, icon: '' })
  assert.equal(two.api.labels().find((it) => it.id === id)?.icon, '')
  two.api.saveLabel({ ...look, id, icon: '"><img onerror=x>' })
  assert.match(two.api.labels().find((it) => it.id === id)?.icon ?? '', /^[a-z-]*$/)
  await two.close()
  await rm(dir, { recursive: true, force: true })
})
