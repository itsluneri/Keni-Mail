import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import electron from 'electron'
import { demoLogos } from '../test/demo-letters.ts'
import { DEMO, demoBoxes, demoFolders } from '../test/demo-mail.ts'
import { startImap, startSmtp } from '../test/servers.ts'

const password = 'demo-password'
const home = await mkdtemp(join(tmpdir(), 'mono-mail-demo-'))
const accounts = []
const servers = []
for (const [index, one] of DEMO.entries()) {
  const imap = await startImap(one.email, password, demoBoxes[index], {
    own: demoFolders[index] ?? {},
    gmail: index === 1,
  })
  const smtp = await startSmtp(one.email, password)
  servers.push({ imap, smtp })
  accounts.push({
    ...one,
    password,
    provider: 'custom',
    username: one.email,
    imap: { host: '127.0.0.1', port: imap.port, security: 'none' },
    smtp: { host: '127.0.0.1', port: smtp.port, security: 'none' },
  })
}

const app = spawn(electron, ['.', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: {
    ...process.env,
    MONOMAIL_HOME: home,
    MONOMAIL_DEMO: JSON.stringify(accounts),
    MONOMAIL_LOGOS: JSON.stringify(demoLogos),
  },
})
process.on('SIGTERM', () => app.kill())
app.on('exit', async () => {
  await rm(home, { recursive: true, force: true })
  process.exit(0)
})
