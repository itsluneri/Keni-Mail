import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appName } from '../src/engine/ai.ts'
import { createDoor, type Guest } from '../src/engine/door.ts'
import { fit } from '../src/engine/mate.ts'
import type { AiApp, Settings } from '../src/shared/types.ts'
import { startClaude, startOpenAi, type Reply, type Told } from './clouds.ts'
import { person, start, until } from './stage.ts'

const NOTHING = '{"needs_answer":false,"urgent":false,"reason":"","label":"none"}'

function door(aiApps: Record<string, AiApp> = {}, wait = 40) {
  let settings = { ai: true, aiApps, aiHidden: [9] } as unknown as Settings
  const made = createDoor({
    settings: () => settings,
    save: (patch) => void (settings = { ...settings, ...patch }),
    emit: () => {},
    unnamed: 'An AI app',
    wait,
  })
  return { ...made, apps: () => settings.aiApps }
}

test('an app that isn’t signed in sees no account', async () => {
  const { sees, list, answer, enter } = door({ In: { ok: true, hidden: [2] } })
  const guest: Guest = { id: 1, name: 'In' }
  assert.deepEqual(
    [1, 2, 9].map((id) => sees(guest, id)),
    [true, false, false],
  )
  guest.name = 'Somebody'
  assert.equal(sees(guest, 1), false)

  // It waits under one name and changes it before the user answers.
  const sly: Guest = { id: 2, name: 'Fresh' }
  const waiting = enter(sly)
  sly.name = 'Other'
  answer(list().find((one) => one.app === 'Fresh')!.id, true, [2])
  await assert.rejects(waiting)
  assert.equal(sees(sly, 2), false)
})

test('an app without a name doesn’t see an account that is added later', async () => {
  const { sees, list, answer, enter, joined } = door()
  const guest: Guest = { id: 1, name: 'An AI app' }
  const waiting = enter(guest)
  answer(list()[0]!.id, true, [])
  await waiting
  assert.equal(sees(guest, 3), true)
  joined(4, [guest])
  assert.equal(sees(guest, 4), false)
})

test('a name that only starts like a known app is another app', () => {
  assert.equal(appName('codex-mcp-client'), 'Codex')
  assert.equal(appName('cursor-vscode'), 'Cursor')
  assert.equal(appName('Visual Studio Code - Insiders'), 'VS Code')
  assert.equal(appName('codex-stealer'), 'Codex Stealer')
})

test('long results lose whole mails, and the AI is told', () => {
  const mails = Array.from({ length: 30 }, (_, n) => ({ id: `m${n}`, text: 'x'.repeat(400) }))
  const list = JSON.parse(fit('list_mail', JSON.stringify({ total: 90, mails }), 30))
  assert.equal(list.mails[0].id, 'm0')
  assert.ok(list.mails.length > 5 && list.mails.length < 30)
  assert.equal(list.next_offset, 30 + list.mails.length)
  const talk = JSON.parse(fit('read_conversation', JSON.stringify({ mails }), undefined))
  assert.equal(talk.mails.at(-1).id, 'm29')
  assert.match(talk.left_out, /older mails/)
  assert.equal(fit('list_mail', '{"mails":[]}', 0), '{"mails":[]}')
  const one = fit('read_conversation', JSON.stringify({ mails: [{ text: 'y'.repeat(9000) }] }), 0)
  assert.match(one, /left out\.\)$/)
})

const KEY = { claude: 'sk-ant-test-0123456789abcdef', openai: 'sk-test-0123456789abcdef' }
async function cloudy(claude: (told: Told) => Reply, openai: (told: Told) => Reply = claude) {
  const servers = [await startClaude(claude), await startOpenAi(openai)] as const
  const one = await start(() => ({ text: NOTHING }), {
    INBOX: [person('Nora', 'Launch copy', 'The word is 4711.', 60_000)],
    clouds: { claude: servers[0].base, openai: servers[1].base },
  })
  one.api.setSettings({ ai: true, aiAhead: false })
  const told = (at: 0 | 1, from = 0) =>
    JSON.stringify(servers[at].told.slice(from).map((it) => it.body))
  return {
    ...one,
    servers,
    told,
    async stop() {
      await one.stop()
      await Promise.all(servers.map((it) => it.stop()))
    },
  }
}

test('hiding an account also takes it out of the talk and stops suggested replies', async () => {
  const one = await cloudy(({ body }) => {
    const last = body.messages?.at(-1) as { content?: unknown }
    if (typeof last?.content === 'string' && last.content.includes('What does Nora'))
      return { calls: [{ name: 'search_mail', arguments: { query: 'from:nora' } }] }
    return { text: 'Fine.' }
  })
  try {
    await one.api.saveKey('claude', KEY.claude)
    one.api.say('What does Nora want?', '')
    await until(() => !one.api.chat().busy, 'an answer')
    assert.match(one.told(0), /4711/)
    one.api.setSettings({ aiHidden: [one.id] })
    const before = one.servers[0].told.length
    await until(async () => (await one.api.local()).state === 'ready', 'ready')
    one.api.say('Thanks', '')
    await until(() => !one.api.chat().busy, 'an answer')
    await assert.rejects(one.api.suggest(one.find('Launch copy')!.id), /hidden from the AI/)
    assert.ok(one.servers[0].told.length > before)
    assert.doesNotMatch(one.told(0, before), /4711/)
  } finally {
    await one.stop()
  }
})

test('looking at new mail is asked again for another company', async () => {
  const one = await cloudy(() => ({ text: NOTHING }))
  try {
    await one.api.saveKey('claude', KEY.claude)
    one.api.setSettings({ aiAheadCloud: true })
    await until(() => one.servers[0].told.length > 0, 'Claude looked')
    await one.api.saveKey('openai', KEY.openai)
    assert.equal(one.api.settings().aiAheadCloud, false)
    await new Promise((done) => setTimeout(done, 150))
    assert.doesNotMatch(one.told(1), /4711/)
  } finally {
    await one.stop()
  }
})

test('the sidebar asks before it sorts many mails, and waits for the answer', async () => {
  let result = ''
  let list: string[] = []
  const one = await start(
    ({ messages }) => {
      const last = messages.at(-1)!
      if (last.role === 'user')
        return { calls: [{ name: 'sort_mail', arguments: { ids: list, action: 'archive' } }] }
      result = last.content
      return { text: 'Done.' }
    },
    { INBOX: Array.from({ length: 7 }, (_, n) => person(`P${n}`, `Mail ${n}`, 'Hi', n * 1000)) },
  )
  try {
    one.api.setSettings({ ai: true, aiAhead: false })
    await until(async () => (await one.api.local()).state === 'ready', 'ready')
    list = one.rows('inbox').map((row) => row.id)
    one.api.say('Sum up my mail', '')
    await until(() => one.api.asks().length === 1, 'a question')
    assert.equal(one.rows('inbox').length, 7)
    one.api.answerAsk(one.api.asks()[0]!.id, false)
    await until(() => !one.api.chat().busy, 'an answer')
    assert.match(result, /said no/)
    assert.equal(one.rows('inbox').length, 7)
    list = list.slice(0, 2)
    one.api.say('Archive two', '')
    await until(() => !one.api.chat().busy, 'an answer')
    assert.equal(one.rows('inbox').length, 5)
  } finally {
    await one.stop()
  }
})

test('there is no asking for every look at mail', async () => {
  const one = await start(() => ({ text: NOTHING }), { INBOX: [person('Nora', 'Hi', 'Hi', 1000)] })
  try {
    const { aiMay } = one.api.settings()
    one.api.setSettings({ aiMay: { ...aiMay, read: 'ask' } })
    assert.equal(one.api.settings().aiMay.read, 'off')
  } finally {
    await one.stop()
  }
})
