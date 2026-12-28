// Keni Mail keeps running after its window is closed. Building replaces the files it runs from,
// so the copy that was started from here has to quit first.
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import electron from 'electron'

const built = await readFile('dist/main.cjs', 'utf8').catch(() => '')
if (built.includes('--quit')) {
  const app = spawn(electron, ['.', '--quit'], { stdio: 'ignore' })
  await new Promise((done) => app.on('exit', done))
}
