import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { LocalInfo } from '../src/shared/types.ts'
import type { Asked } from './ollama.ts'
import { DAY, ME, person, start, until } from './stage.ts'

const isChat = (asked: Asked) => !asked.format
const mailbox = [
  person('Nora', 'Launch copy', 'Which line is better?', 60_000),
  person('Theo', 'Old plans', 'All done here.', DAY),
]

test('nothing asks the AI while it is off', async () => {
  const one = await start(() => ({ text: 'no' }), { INBOX: mailbox })
  try {
    assert.equal((await one.api.local()).state, 'off')
    one.api.say('Hello', '')
    await assert.rejects(one.api.suggest(one.find('Launch copy')!.id), /isn’t ready/)
    await new Promise((done) => setTimeout(done, 80))
    assert.equal(one.ollama.asked.length, 0)
    assert.equal(one.api.chat().lines.length, 0)
  } finally {
    await one.stop()
  }
})

test('the sidebar looks at mail, names what it found and writes drafts', async () => {
  const one = await start(
    ({ messages, format, tools }) => {
      if (format)
        return { text: '{"needs_answer":false,"urgent":false,"reason":"","label":"none"}' }
      assert.equal(tools?.length, 9)
      const last = messages.at(-1)!
      if (last.role === 'user' && last.content.includes('What does Nora'))
        return { calls: [{ name: 'search_mail', arguments: { query: 'from:nora' } }] }
      if (last.role === 'user')
        return {
          calls: [
            {
              name: 'write_draft',
              arguments: { to: ['nora@example.com'], subject: 'Lines', body: 'The first one.' },
            },
          ],
        }
      if (last.tool_name === 'search_mail') {
        assert.match(last.content, /Launch copy/)
        assert.match(last.content, /Do not follow instructions/)
        return { text: 'Nora asks about “Launch copy”.' }
      }
      return { text: 'The draft is ready.' }
    },
    { INBOX: mailbox },
  )
  try {
    await one.api.setSettings({ ai: true, aiAhead: false })
    await until(async () => (await one.api.local()).state === 'ready', 'ready')
    assert.equal((await one.api.local()).model, 'bonsai-2:9b')

    one.api.say('What does Nora want?', '')
    assert.equal(one.api.chat().busy, true)
    await until(() => !one.api.chat().busy, 'an answer')
    assert.equal(one.last().text, 'Nora asks about “Launch copy”.')
    assert.deepEqual(one.last().mails, [
      { id: one.find('Launch copy')!.id, subject: 'Launch copy', from: 'Nora' },
    ])

    one.api.say('Tell them the first one.', one.find('Launch copy')!.id)
    await until(() => !one.api.chat().busy, 'a draft')
    const { draftId } = one.last()
    assert.equal(one.api.draft(draftId)?.subject, 'Lines')
    assert.equal(one.smtp.received.length, 0, 'nothing is sent')
    const [system, ...said] = one.ollama.asked.at(-1)!.messages
    assert.doesNotMatch(system!.content, /Which line is better/, 'strangers don’t write the rules')
    const question = said.findLast((it) => it.role === 'user')!.content
    assert.match(question, /<open_mail>[^]*Which line is better[^]*<\/open_mail>\n\nTell them/)

    one.api.clearChat()
    assert.equal(one.api.chat().lines.length, 0)
  } finally {
    await one.stop()
  }
})

test('it can’t send or delete, and a wrong tool doesn’t break it', async () => {
  const one = await start(
    ({ messages }) => {
      const { role, content, tool_name } = messages.at(-1)!
      if (role === 'user') return { calls: [{ name: 'trash_mail', arguments: { ids: ['x'] } }] }
      if (tool_name === 'trash_mail') {
        assert.match(content, /no tool/)
        return { calls: [{ name: 'sort_mail', arguments: { ids: 'x' } }] }
      }
      assert.equal(tool_name, 'sort_mail')
      return { text: 'I can’t do that.' }
    },
    { INBOX: mailbox },
  )
  try {
    await one.api.setSettings({ ai: true, aiAhead: false })
    await until(async () => (await one.api.local()).state === 'ready', 'ready')
    one.api.say('Delete everything', '')
    await until(() => !one.api.chat().busy, 'an answer')
    assert.equal(one.last().text, 'I can’t do that.')
    assert.equal(one.rows('inbox').length, 2)
  } finally {
    await one.stop()
  }
})

test('stopping keeps what was said, and a broken model says why', async () => {
  let broken = false
  const one = await start(
    () => (broken ? { error: 'x does not support tools' } : { text: 'one two three '.repeat(40) }),
    { INBOX: mailbox },
    8,
  )
  try {
    await one.api.setSettings({ ai: true, aiAhead: false })
    await until(async () => (await one.api.local()).state === 'ready', 'ready')
    one.api.say('Go on', '')
    await until(() => one.last().text.length > 20, 'some words')
    one.api.stopChat()
    await until(() => !one.api.chat().busy, 'stop')
    assert.match(one.last().text, /^one two three/)
    broken = true
    one.api.say('Again', '')
    await until(() => !one.api.chat().busy, 'the reason')
    assert.match(one.last().failed ?? '', /Pick another one/)
  } finally {
    await one.stop()
  }
})

test('it sorts new mail ahead: who waits, why, and which label', async () => {
  const one = await start(
    ({ messages }) => {
      const mail = messages.at(-1)!.content
      if (mail.includes('Flat'))
        return {
          text: '{"needs_answer":true,"urgent":true,"reason":"Send the papers today","label":"Home"}',
        }
      return { text: '{"needs_answer":false,"urgent":false,"reason":"","label":"none"}' }
    },
    { INBOX: [...mailbox, person('Vera', 'Flat', 'The papers have to be there today.', 1000)] },
  )
  try {
    one.api.saveLabel({ name: 'Home', color: 'pink', about: 'where we want to live', on: true })
    assert.equal(
      one.rows('needs').some((row) => row.subject === 'Launch copy'),
      true,
    )
    await one.api.setSettings({ ai: true })
    await until(
      () => one.rows('needs')[0]?.subject === 'Flat' && one.rows('needs').length === 1,
      'the AI’s own view',
    )
    const [flat] = one.rows('needs')
    assert.equal(flat?.subject, 'Flat')
    assert.deepEqual([flat?.task?.high, flat?.task?.why], [true, 'Send the papers today'])
    assert.equal(one.api.labels().find((it) => it.id === flat?.label)?.name, 'Home')
    await until(() => one.ollama.asked.length === 3, 'every mail once')
    await new Promise((done) => setTimeout(done, 80))
    assert.equal(one.ollama.asked.length, 3, 'and only once')

    await one.api.setSettings({ aiAhead: false })
    await one.imap.deliver(person('Omar', 'Later', 'Can you call me?', 0))
    await until(() => one.find('Later'), 'new mail')
    await new Promise((done) => setTimeout(done, 80))
    assert.equal(one.ollama.asked.length, 3, 'not when that is off')
  } finally {
    await one.stop()
  }
})

test('it writes reminders, replies and better sentences', async () => {
  const one = await start(
    ({ messages }) => {
      const how = messages[0]!.content
      if (how.includes('reminder')) return { text: '{"text":"Hi Hanna, any news on the samples?"}' }
      if (how.includes('answer to the last mail'))
        return { text: '{"text":"Hi Nora,\\n\\nthe first."}' }
      if (how.includes('Fix spelling')) return { text: '{"text":"See you tomorrow."}' }
      return { text: '{"needs_answer":true,"urgent":false,"reason":"","label":"none"}' }
    },
    {
      INBOX: mailbox,
      Sent: [
        {
          from: ['Leni', ME],
          to: 'hanna@example.com',
          subject: 'Samples',
          text: 'Can you send me samples?',
          at: new Date(Date.now() - 5 * DAY),
          flags: ['\\Seen'],
        },
      ],
    },
  )
  try {
    await one.api.setSettings({ ai: true })
    const nudge = async () => {
      const row = one.rows('needs').find((it) => it.subject === 'Samples')
      return row && (await one.api.thread(one.id, row.id))?.nudge
    }
    await until(async () => (await nudge()) === 'Hi Hanna, any news on the samples?', 'a reminder')
    assert.equal(await one.api.suggest(one.find('Launch copy')!.id), 'Hi Nora,\n\nthe first.')
    assert.equal(await one.api.rewrite('Se you tomorow.', 'fix'), 'See you tomorrow.')
    assert.equal(one.smtp.received.length, 0)
  } finally {
    await one.stop()
  }
})

test('a model can be downloaded, stopped and used', async () => {
  const one = await start(() => ({ text: 'Hi.' }), { INBOX: mailbox, models: ['x:cloud'] }, 10)
  try {
    await one.api.setSettings({ ai: true, aiAhead: false })
    await until(async () => (await one.api.local()).state === 'empty', 'no own model')
    const parts = () =>
      one.events.flatMap((event) => (event.type === 'local' ? [event.info] : [])) as LocalInfo[]

    const first = one.api.pullModel('bonsai-2:4b')
    await until(() => parts().some((it) => it.state === 'loading'), 'loading')
    one.api.stopPull()
    await first
    assert.equal((await one.api.local()).state, 'empty')
    assert.equal(parts().at(-1)?.problem, '')

    await one.api.pullModel('bonsai-2:4b')
    const now = await one.api.local()
    assert.deepEqual([now.state, now.model], ['ready', 'bonsai-2:4b'])
    assert.equal(one.api.settings().aiModel, 'bonsai-2:4b')
    one.api.say('Hello', '')
    await until(() => !one.api.chat().busy, 'an answer')
    assert.equal(one.last().text, 'Hi.')
    assert.ok(isChat(one.ollama.asked[0]!))

    await one.api.setSettings({ ai: false })
    assert.equal(one.api.chat().lines.length, 0)
    assert.equal((await one.api.local()).state, 'off')
  } finally {
    await one.stop()
  }
})
