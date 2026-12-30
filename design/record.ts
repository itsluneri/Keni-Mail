/**
 * Writes the made-up mails of the demo down once, so the page can show them without an engine.
 * Run `node design/record.ts` after changing them in test/demo-mail.ts.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createEngine } from '../src/engine/engine.ts'
import type { ThreadRow, View } from '../src/shared/types.ts'
import { demoLogos } from '../test/demo-letters.ts'
import { DEMO, demoBoxes, demoFolders } from '../test/demo-mail.ts'
import { startImap, startSmtp } from '../test/servers.ts'

const PASSWORD = 'demo-password'
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const dir = await mkdtemp(join(tmpdir(), 'keni-mail-record-'))
const { api, close } = await createEngine({
  dir,
  encrypt: async (text) => text,
  decrypt: async (text) => text,
  openExternal: () => {},
  openPath: async () => {},
  emit: () => {},
  findLogo: async (site: string) => (demoLogos as Record<string, string>)[site] ?? '',
})

for (const [index, one] of DEMO.entries()) {
  const imap = await startImap(one.email, PASSWORD, demoBoxes[index] ?? {}, {
    own: demoFolders[index] ?? {},
    gmail: index === 1,
  })
  const smtp = await startSmtp(one.email, PASSWORD)
  const server = (port: number) => ({ host: '127.0.0.1', port, security: 'none' as const })
  await api.addAccount({
    ...one,
    password: PASSWORD,
    provider: 'custom',
    username: one.email,
    imap: server(imap.port),
    smtp: server(smtp.port),
  })
}
for (let i = 0; i < 200 && api.accounts().some((one) => one.state !== 'ready'); i++) await wait(50)
await wait(1500)

const accounts = api.accounts()
const mails: { row: ThreadRow; thread: unknown }[] = []
const sent: ThreadRow[] = []
const invites: Record<string, unknown> = {}
/** The pictures inside a mail, and what its files look like. */
const inline: Record<string, Record<string, string>> = {}
const files: Record<string, { data: string | null; text: string; cut: boolean }> = {}
for (const { id, folders } of accounts) {
  const views: View[] = [
    ...(['inbox', 'archive', 'junk', 'trash'] as const).map(
      (role) => ({ kind: 'role', role }) as View,
    ),
    { kind: 'needs' },
    { kind: 'starred' },
    { kind: 'snoozed' },
    ...folders.map((one) => ({ kind: 'folder', id: one.id }) as View),
  ]
  const seen = new Set<string>()
  for (const view of views)
    for (const row of api.threads(id, view, 500).rows) {
      if (seen.has(row.id)) continue
      seen.add(row.id)
      const thread = api.thread(id, row.id)
      if (!thread) continue
      mails.push({ row, thread })
      for (const one of thread.messages) {
        const invite = await api.invite(one.id).catch(() => null)
        if (invite) invites[one.id] = invite
        if (/cid:/i.test(one.html)) inline[one.id] = await api.inline(one.id)
        for (const file of one.attachments) {
          const look = file.inline ? null : await api.preview(file.id).catch(() => null)
          if (look)
            files[file.id] = {
              ...look,
              data: look.data && Buffer.from(look.data).toString('base64'),
            }
        }
      }
    }
  for (const row of api.threads(id, { kind: 'role', role: 'sent' }, 500).rows) {
    sent.push(row)
    if (!seen.has(row.id)) mails.push({ row, thread: api.thread(id, row.id) })
  }
}

const out = {
  at: Date.now(),
  settings: api.settings(),
  accounts,
  counts: Object.fromEntries(
    [0, ...accounts.map((one) => one.id)].map((id) => [id, api.counts(id)]),
  ),
  labels: api.labels(),
  rules: api.rules(),
  templates: api.templates(),
  subscriptions: accounts.flatMap((one) => api.subscriptions(one.id)),
  people: accounts.flatMap((one) => api.contacts(one.id, '', true)),
  shelves: api.shelves(1),
  logos: demoLogos,
  invites,
  inline,
  files,
  sent,
  mails,
}
await writeFile(new URL('./mails.json', import.meta.url), JSON.stringify(out, null, 1))
console.log(`${mails.length} conversations, ${sent.length} of them sent`)
await close()
await rm(dir, { recursive: true, force: true })
process.exit(0)
