import { spawn } from 'node:child_process'
import electron from 'electron'
import { createServer } from 'vite'
import { watch } from './build.js'

const server = await createServer()
await server.listen()
const url = server.resolvedUrls?.local[0]

let app
let timer
const launch = () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    const before = app
    const start = () => {
      app = spawn(electron, ['.', ...process.argv.slice(2)], {
        stdio: 'inherit',
        env: { ...process.env, MONOMAIL_DEV_URL: url },
      })
      const mine = app
      app.on('exit', () => {
        if (app === mine) process.exit(0)
      })
    }
    if (!before) return start()
    app = undefined
    before.once('exit', start)
    before.kill()
  }, 200)
}
await watch(launch)
