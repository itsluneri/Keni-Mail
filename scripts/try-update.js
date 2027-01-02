// Installs Keni Mail on a Windows that has never seen it, and lets it update itself twice: once with the button, once
// by being closed. Made for the machines at GitHub (.github/workflows/try.yml), because it really installs the app.
import { execFileSync, spawn } from 'node:child_process'
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import { basename, join } from 'node:path'

if (!process.env.CI) throw new Error('This installs the app for real, so it only runs at GitHub.')

const VERSIONS = ['0.0.1', '0.0.2', '0.0.3']
const PORT = 8099
const OUT = 'try'
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const say = (text) => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`)
async function until(check, label, seconds = 120) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(500)) {
    // While the app is being replaced, its file is gone for a moment.
    const found = await (async () => check())().catch(() => undefined)
    if (found) return found
  }
  throw new Error(`Timed out: ${label}`)
}

// The same app three times, only with another number and another place to look for updates.
const config = readFileSync('electron-builder.yml', 'utf8')
mkdirSync(OUT, { recursive: true })
for (const version of VERSIONS) {
  const own = config
    .replace(
      /publish:\n(?: {2}.*\n)+/,
      `publish:\n  provider: generic\n  url: http://127.0.0.1:${PORT}\n`,
    )
    .replace('  output: release\n', `  output: ${OUT}/${version}\n`)
  if (!own.includes('provider: generic') || !own.includes(`${OUT}/${version}`))
    throw new Error('electron-builder.yml looks different now.')
  writeFileSync(`${OUT}/${version}.yml`, `${own}extraMetadata:\n  version: ${version}\n`)
  say(`Building ${version}`)
  execFileSync(
    process.execPath,
    [
      'node_modules/electron-builder/cli.js',
      '--win',
      '--x64',
      '--publish',
      'never',
      '--config',
      `${OUT}/${version}.yml`,
    ],
    { stdio: 'inherit' },
  )
}

let offered = VERSIONS[0]
createServer((request, response) => {
  const path = join(OUT, offered, basename(new URL(request.url, 'http://x').pathname))
  if (!existsSync(path)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-length': statSync(path).size })
  createReadStream(path).pipe(response)
}).listen(PORT, '127.0.0.1')

const shell = (text) =>
  execFileSync('powershell.exe', ['-NoProfile', '-Command', text], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
const exe = () =>
  shell(
    `Get-ChildItem "$env:LOCALAPPDATA\\Programs" -Recurse -Filter 'Keni Mail.exe' -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName`,
  )
const versionOf = (path) =>
  shell(`(Get-Item -LiteralPath '${path}').VersionInfo.ProductVersion`).replace(
    /(\.0)$/,
    (end, _, at, all) => (all.split('.').length > 3 ? '' : end),
  )
const runs = () => shell(`@(Get-Process 'Keni Mail' -ErrorAction SilentlyContinue).Count`) !== '0'

/** Talks to the page inside of the app. */
async function page() {
  const target = await until(
    async () =>
      (await (await fetch('http://127.0.0.1:9222/json')).json()).find(
        (one) => one.type === 'page' && one.url.startsWith('app://'),
      ),
    'the window',
  )
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, failed) => Object.assign(socket, { onopen: done, onerror: failed }))
  let next = 1
  const waiting = new Map()
  socket.onmessage = ({ data }) => {
    const { id, result } = JSON.parse(data)
    waiting.get(id)?.(result)
  }
  const ask = (method, params = {}) =>
    new Promise((done) => {
      waiting.set(next, done)
      socket.send(JSON.stringify({ id: next++, method, params }))
    })
  return {
    run: async (expression) =>
      (await ask('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))
        ?.result?.value,
    async picture(name) {
      const { data } = await ask('Page.captureScreenshot', { format: 'png' })
      writeFileSync(`${OUT}/${name}.png`, Buffer.from(data, 'base64'))
    },
    close: () => socket.close(),
  }
}

/** Opens it, and waits until it has loaded the newer version. */
async function open(path, next) {
  offered = next
  spawn(path, ['--remote-debugging-port=9222'], { detached: true, stdio: 'ignore' }).unref()
  const it = await page()
  await it.run(`window.seen = []; keni.onUpdate((one) => seen.push(one.state + ' ' + one.next)); 1`)
  const words = await until(
    () => it.run('document.body.innerText.trim().slice(0, 200)'),
    'words in the window',
  )
  say(`It shows: ${words.replace(/\s+/g, ' ')}`)
  await wait(6000)
  await it.picture(`window-${versionOf(path)}`)
  if (next !== versionOf(path))
    await until(
      () => it.run(`seen.includes('ready ${next}')`),
      `version ${next} to be loaded`,
      180,
    ).catch(async (error) => {
      say(`It said: ${await it.run('seen.join()')}`)
      throw error
    })
  return it
}

say('Installing the first one')
execFileSync(join(OUT, VERSIONS[0], `Keni-Mail-${VERSIONS[0]}-x64.exe`), ['/S'], {
  stdio: 'inherit',
})
const path = await until(exe, 'the installed app')
say(`Installed ${versionOf(path)} at ${path}`)

const first = await open(path, VERSIONS[1])
say('Pressing the button')
await first.run('keni.installUpdate(); 1')
await until(() => versionOf(exe()) === VERSIONS[1], `version ${VERSIONS[1]} after the button`)
await until(runs, 'it to open again by itself', 60)
say(`Updated to ${versionOf(exe())} with the button, and it is open again`)

await wait(4000)
execFileSync(path, ['--quit'])
await until(() => !runs(), 'it to close')
const second = await open(path, VERSIONS[2])
second.close()
say('Closing it')
execFileSync(path, ['--quit'])
await until(() => versionOf(exe()) === VERSIONS[2], `version ${VERSIONS[2]} after closing`)
say(`Updated to ${versionOf(exe())} by closing it`)

await until(() => !runs(), 'the installer to be done')
await wait(3000)
const last = await open(path, VERSIONS[2])
await until(
  () => last.run(`seen.some((one) => one.startsWith('latest'))`),
  'it to know that it is the newest',
)
say('It knows that it is the newest one. Everything works.')
process.exit(0)
