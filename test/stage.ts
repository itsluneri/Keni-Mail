import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEngine } from '../src/engine/engine.ts'
import { FREE } from '../src/shared/shop.ts'
import type { Cloud, EngineEvent } from '../src/shared/types.ts'
import { startOllama, type Answer, type Asked } from './ollama.ts'
import { startImap, startSmtp, type Seed } from './servers.ts'

export const ME = 'leni@keni.test'
const PASS = 'test-password'
export const DAY = 86_400_000

export async function until(check: () => unknown, label: string, ms = 8000) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 15))
  }
  assert.fail(`Timed out: ${label}`)
}

export const person = (name: string, subject: string, text: string, ago: number): Seed => ({
  from: [name, `${name.toLowerCase()}@example.com`],
  subject,
  text,
  at: new Date(Date.now() - ago),
})

/** The whole engine with one mailbox and an AI that says what a test tells it to. */
export async function start(
  answer: (asked: Asked) => Answer,
  {
    INBOX,
    Sent = [],
    models = ['bonsai-2:9b'],
    clouds = {},
  }: {
    INBOX: Seed[]
    Sent?: Seed[]
    models?: string[]
    clouds?: Partial<Record<Cloud, string>>
  },
  pace = 0,
) {
  const imap = await startImap(ME, PASS, { INBOX, Sent })
  const smtp = await startSmtp(ME, PASS)
  const ollama = await startOllama({ models, answer, pace })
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
    ollama: { base: ollama.base, rest: 5 },
    clouds,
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
  const rows = (kind: 'inbox' | 'needs') =>
    api.threads(id, kind === 'needs' ? { kind } : { kind: 'role', role: kind }, 50).rows
  await until(() => rows('inbox').length === INBOX.length, 'all mail')
  return {
    api,
    id,
    dir,
    imap,
    smtp,
    ollama,
    events,
    rows,
    find: (subject: string) => rows('inbox').find((row) => row.subject === subject),
    last: () => api.chat().lines.at(-1)!,
    async stop() {
      await engine.close()
      await Promise.all([imap.stop(), smtp.stop(), ollama.stop()])
      await rm(dir, { recursive: true, force: true })
    },
  }
}
