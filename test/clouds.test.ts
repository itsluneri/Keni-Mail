import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Cloud } from '../src/shared/types.ts'
import { startClaude, startOpenAi, type Reply, type Told } from './clouds.ts'
import { DAY, person, start, until } from './stage.ts'

const mailbox = [
  person('Nora', 'Launch copy', 'Which line is better?', 60_000),
  person('Theo', 'Old plans', 'All done here.', DAY),
]
const KEYS: Record<Cloud, string> = {
  claude: 'sk-ant-test-0123456789abcdef',
  openai: 'sk-test-0123456789abcdef',
}
const servers = { claude: startClaude, openai: startOpenAi }

/** What the AI was told last, however the company spells it. */
function lastOf({ body }: Told) {
  const messages = (body.messages ?? body.input) as {
    role?: string
    content?: string | { content?: string }[]
    output?: string
  }[]
  const last = messages.at(-1)!
  const result = typeof last.content === 'object' ? last.content[0]?.content : last.output
  return result === undefined
    ? { asked: String(last.content), result: '' }
    : { asked: '', result: String(result) }
}
const formatOf = ({ body }: Told) => body.output_config?.format ?? body.text?.format

async function stage(cloud: Cloud, answer: (told: Told) => Reply, pace = 0) {
  const other: Cloud = cloud === 'claude' ? 'openai' : 'claude'
  const server = await servers[cloud](answer, pace)
  const rival = await servers[other](() => ({ text: 'From the other one.' }))
  const one = await start(() => ({ text: 'From this computer.' }), {
    INBOX: mailbox,
    clouds: { [cloud]: server.base, [other]: rival.base } as Record<Cloud, string>,
  })
  await one.api.setSettings({ ai: true, aiAhead: false })
  await until(async () => (await one.api.local()).state === 'ready', 'ready')
  const ask = async (text: string, threadId = '') => {
    one.api.say(text, threadId)
    await until(() => !one.api.chat().busy, `answer to ${text}`)
    return one.last()
  }
  return {
    ...one,
    cloud,
    other,
    server,
    rival,
    ask,
    async stop() {
      await one.stop()
      await Promise.all([server.stop(), rival.stop()])
    },
  }
}

for (const cloud of ['claude', 'openai'] as const) {
  test(`${cloud}: a key is tried first, kept locked away and can be removed`, async () => {
    const one = await stage(cloud, () => ({ text: 'Hi.' }))
    try {
      const { api } = one
      await assert.rejects(api.saveKey(cloud, 'my key'), /doesn’t look like a key/)
      await assert.rejects(api.saveKey(cloud, KEYS[one.other]), /This key is from/)
      const wrong = KEYS[cloud].replace('test', 'gone')
      await assert.rejects(api.saveKey(cloud, wrong), /doesn’t accept this key/)
      assert.equal(one.server.checks.length + one.rival.checks.length, 0)
      assert.deepEqual((await api.local()).keys, [])
      assert.equal(api.settings().aiFrom, 'local')

      await api.saveKey(cloud, ` ${KEYS[cloud]}\n`)
      const info = await api.local()
      assert.deepEqual([info.state, info.from, info.keys], ['ready', cloud, [cloud]])
      assert.equal(api.settings().aiFrom, cloud)
      assert.equal(JSON.stringify([info, api.settings(), one.events]).includes('test-0123'), false)
      for (const name of await readdir(one.dir))
        if (name.startsWith('mail.db'))
          assert.equal((await readFile(join(one.dir, name))).includes(KEYS[cloud]), false, name)

      await new Promise((done) => setTimeout(done, 80))
      assert.equal(one.server.told.length, 0, 'nothing goes out before a question')

      await api.removeKey(cloud)
      assert.deepEqual((await api.local()).keys, [])
      assert.equal(api.settings().aiFrom, 'local')
    } finally {
      await one.stop()
    }
  })

  test(`${cloud}: it looks things up, answers and remembers`, async () => {
    const one = await stage(cloud, (told) => {
      const { asked, result } = lastOf(told)
      assert.equal(told.key, KEYS[cloud])
      assert.equal(told.body.tools.length, 9)
      if (asked.includes('Nora'))
        return { calls: [{ name: 'search_mail', arguments: { query: 'from:nora' } }] }
      if (result) {
        assert.match(result, /Launch copy/)
        return { text: 'Nora asks about “Launch copy”.' }
      }
      assert.match(JSON.stringify(told.body), /Launch copy/)
      return { text: 'The second one.' }
    })
    try {
      await one.api.saveKey(cloud, KEYS[cloud])
      const first = await one.ask('What does Nora want?')
      assert.equal(first.failed, undefined)
      assert.equal(first.text, 'Nora asks about “Launch copy”.')
      assert.deepEqual(
        first.mails.map((mail) => mail.subject),
        ['Launch copy'],
      )
      const second = await one.ask('And which line?')
      assert.equal(second.failed, undefined)
      assert.equal(second.text, 'The second one.')
      assert.equal(one.server.told.length, 3)
      assert.equal(one.ollama.asked.length, 0)
      const said = JSON.stringify(one.server.told[0]!.body)
      assert.equal(said.includes('You run on their computer'), false)

      const model = cloud === 'claude' ? 'claude-haiku-5-5' : 'gpt-6-luna'
      assert.notEqual(one.server.told[0]!.model, model)
      await one.api.setSettings({ aiCloud: { ...one.api.settings().aiCloud, [cloud]: model } })
      assert.equal((await one.ask('Again?')).failed, undefined)
      assert.equal(one.server.told.at(-1)!.model, model)
    } finally {
      await one.stop()
    }
  })

  test(`${cloud}: replies and corrections`, async () => {
    const one = await stage(cloud, (told) => {
      assert.ok(formatOf(told))
      assert.equal(told.body.tools, undefined)
      return { text: '{"text":"The first one."}' }
    })
    try {
      await one.api.saveKey(cloud, KEYS[cloud])
      assert.equal(await one.api.suggest(one.find('Launch copy')!.id), 'The first one.')
      assert.equal(await one.api.rewrite('teh first', 'fix'), 'The first one.')
    } finally {
      await one.stop()
    }
  })

  test(`${cloud}: says what went wrong, and the next question still works`, async () => {
    const wrongs: [Reply, RegExp][] = [
      cloud === 'claude'
        ? [{ status: 402, code: 'billing_error' }, /no credit left/]
        : [{ status: 429, code: 'insufficient_quota' }, /no credit left/],
      [{ status: 429, code: 'rate_limit_error' }, /Wait a minute/],
      [{ status: 404, code: 'not_found_error' }, /doesn’t have this model/],
      [{ status: 503, code: 'overloaded_error' }, /Try again in a minute/],
      cloud === 'claude'
        ? [{ stop: 'refusal' }, /didn’t want to answer/]
        : [{ stop: 'content_filter' }, /didn’t want to answer/],
    ]
    let now: Reply = {}
    const one = await stage(cloud, () => now)
    try {
      await one.api.saveKey(cloud, KEYS[cloud])
      for (const [reply, said] of wrongs) {
        now = reply
        assert.match((await one.ask('Hello?')).failed ?? '', said)
      }
      now = { text: 'Hello.' }
      const good = await one.ask('Hello now?')
      assert.equal(good.failed, undefined)
      assert.equal(good.text, 'Hello.')
      const { body } = one.server.told.at(-1)!
      assert.equal((body.messages ?? body.input).length, 1, 'failed questions are forgotten')
    } finally {
      await one.stop()
    }
  })

  test(`${cloud}: stopping in the middle leaves a talk that goes on`, async () => {
    const one = await stage(
      cloud,
      (told) =>
        lastOf(told).asked.includes('long')
          ? { text: 'word '.repeat(200) }
          : { text: 'Short again.' },
      5,
    )
    try {
      await one.api.saveKey(cloud, KEYS[cloud])
      one.api.say('Say something long', '')
      await until(() => one.last().text.length > 20, 'the first words')
      one.api.stopChat()
      await until(() => !one.api.chat().busy, 'stopped')
      assert.match(one.last().text, /^word word/)
      assert.equal((await one.ask('And now?')).text, 'Short again.')
    } finally {
      await one.stop()
    }
  })

  test(`${cloud}: new mail only goes there when that is switched on, and it rests after a no`, async () => {
    let broke = true
    const one = await stage(cloud, (told) => {
      assert.ok(formatOf(told))
      if (broke) return { status: 429, code: 'rate_limit_error' }
      return { text: '{"needs_answer":true,"urgent":true,"reason":"Pick a line","label":"none"}' }
    })
    try {
      await one.api.setSettings({ aiAhead: true })
      await one.api.saveKey(cloud, KEYS[cloud])
      await new Promise((done) => setTimeout(done, 80))
      assert.equal(one.server.told.length, 0)

      await one.api.setSettings({ aiAheadCloud: true })
      await until(() => one.server.told.length > 0, 'the first look')
      await new Promise((done) => setTimeout(done, 120))
      assert.equal(one.server.told.length, 1, 'it rests')

      broke = false
      await one.api.saveKey(cloud, KEYS[cloud])
      await until(
        () => one.rows('needs').some((row) => row.task?.why === 'Pick a line'),
        'a priority',
      )
    } finally {
      await one.stop()
    }
  })

  test(`${cloud}: another AI never hears what was said before`, async () => {
    const one = await stage(cloud, () => ({ text: 'Fine.' }))
    try {
      assert.equal((await one.ask('My secret is 4711')).text, 'From this computer.')
      await one.api.saveKey(cloud, KEYS[cloud])
      assert.equal(one.api.chat().lines.length, 0)
      await one.ask('Hello')
      assert.equal(JSON.stringify(one.server.told).includes('4711'), false)
      await one.api.saveKey(one.other, KEYS[one.other])
      assert.equal((await one.ask('Hello again')).text, 'From the other one.')
      assert.equal(JSON.stringify(one.rival.told).includes('Fine.'), false)
    } finally {
      await one.stop()
    }
  })
}
