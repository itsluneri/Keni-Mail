// Hands the finished app to a phone in the same wifi: node scripts/hand.js. Its page has the app, and a link that
// lets Keni get every later version from here by itself. It gives out these files and nothing else.
const { createReadStream, existsSync, readFileSync, statSync } = require('node:fs')
const { createServer } = require('node:http')
const { networkInterfaces } = require('node:os')
const { join } = require('node:path')

const dir = process.env.KENI_HAND ?? join(__dirname, '..', 'dist', 'phone')
const news = () => JSON.parse(readFileSync(join(dir, 'phone.json'), 'utf8'))
if (!existsSync(join(dir, 'phone.json')))
  throw new Error('There is no app yet. Build it with node scripts/apk.js first.')
const PORT = Number(process.env.KENI_PORT ?? 8090)

const home = Object.entries(networkInterfaces())
  .filter(([name]) => !/vethernet|virtual|vmware|docker|wsl|loopback/i.test(name))
  .flatMap(([, all]) => all ?? [])
  .filter((one) => one.family === 'IPv4' && !one.internal)
  .map((one) => one.address)
  .sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')))[0]
if (!home) throw new Error('This computer isn’t in a network.')

const icon = readFileSync(join(__dirname, '..', 'assets', 'icon.png')).toString('base64')
const page = ({ version, file }) => `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Keni Mail</title>
<style>
  :root { color-scheme: light dark; --page: #f4f4f5; --text: #18181b; --dim: #6b6b74; --soft: #e6e9f8; --on: #1332d3 }
  @media (prefers-color-scheme: dark) { :root { --page: #0b0b0d; --text: #f4f4f5; --dim: #a0a0aa; --soft: #1c2138; --on: #aebbff } }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 24px; box-sizing: border-box; background: var(--page); color: var(--text); font: 16px/1.5 system-ui, sans-serif; text-align: center }
  img { width: 84px }
  h1 { margin: 8px 0 0; font-size: 24px; font-weight: 600 }
  p { margin: 0 0 12px; max-width: 300px; color: var(--dim) }
  a { width: 300px; max-width: 100%; padding: 16px 0; border-radius: 28px; background: #1332d3; color: #fff; font-weight: 600; text-decoration: none }
  a + a { background: var(--soft); color: var(--on) }
</style>
<img src="data:image/png;base64,${icon}" alt="">
<h1>Keni Mail ${version}</h1>
<p>Install it first. Then come back here and connect it, so new versions come by themselves.</p>
<a href="/${file}">1. Install</a>
<a href="kenimail://computer?h=${home}&amp;p=${PORT}">2. Connect to this computer</a>
</html>`

createServer((request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) return response.writeHead(405).end()
  const now = news()
  if (request.url === '/')
    return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page(now))
  const name = request.url.slice(1)
  if (name !== 'phone.json' && name !== now.file) return response.writeHead(404).end()
  const path = join(dir, name)
  const app = name === now.file
  response.writeHead(200, {
    'content-type': app ? 'application/vnd.android.package-archive' : 'application/json',
    'content-length': statSync(path).size,
    'cache-control': 'no-store',
    ...(app ? { 'content-disposition': `attachment; filename="${name}"` } : {}),
  })
  if (request.method === 'HEAD') return response.end()
  if (app) console.log(`A phone gets ${now.version} (${now.code}): ${request.socket.remoteAddress}`)
  createReadStream(path)
    .on('end', () => app && console.log('Done.'))
    .pipe(response)
}).listen(PORT, home, async () => {
  const link = `http://${home}:${PORT}/`
  const { generate } = await import('toqr').then((all) => ({
    generate: all.default ?? all.toQR ?? all,
  }))
  const dots = generate(link)
  const size = Math.sqrt(dots.length)
  const at = (x, y) => x >= 0 && y >= 0 && x < size && y < size && dots[y * size + x]
  // Two rows fit into one line of text. White around it, or cameras don’t see it in a dark window.
  for (let y = -2; y < size + 2; y += 2) {
    let line = ''
    for (let x = -2; x < size + 2; x++)
      line += [' ', '▀', '▄', '█'][(at(x, y) ? 0 : 1) + (at(x, y + 1) ? 0 : 2)]
    console.log(line)
  }
  console.log(`\nScan it with the camera of your phone, or open ${link}\nCtrl+C stops it.`)
})
