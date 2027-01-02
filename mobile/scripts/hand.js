// Hands the finished app to a phone in the same wifi: node scripts/hand.js. It gives out this one file and nothing else.
const { createReadStream, existsSync, statSync } = require('node:fs')
const { createServer } = require('node:http')
const { networkInterfaces } = require('node:os')
const { join } = require('node:path')

const file = join(__dirname, '..', 'dist', 'Keni-Mail.apk')
if (!existsSync(file))
  throw new Error('There is no app yet. Build it with node scripts/apk.js first.')
const PORT = 8090

const home = Object.entries(networkInterfaces())
  .filter(([name]) => !/vethernet|virtual|vmware|docker|wsl|loopback/i.test(name))
  .flatMap(([, all]) => all ?? [])
  .filter((one) => one.family === 'IPv4' && !one.internal)
  .map((one) => one.address)
  .sort((a, b) => Number(b.startsWith('192.168.')) - Number(a.startsWith('192.168.')))[0]
if (!home) throw new Error('This computer isn’t in a network.')

createServer((request, response) => {
  if (request.url !== '/Keni-Mail.apk' || !['GET', 'HEAD'].includes(request.method))
    return response.writeHead(404).end()
  response.writeHead(200, {
    'content-type': 'application/vnd.android.package-archive',
    'content-length': statSync(file).size,
    'content-disposition': 'attachment; filename="Keni-Mail.apk"',
  })
  if (request.method === 'HEAD') return response.end()
  console.log(`A phone gets it: ${request.socket.remoteAddress}`)
  createReadStream(file)
    .on('end', () => console.log('Done.'))
    .pipe(response)
}).listen(PORT, home, async () => {
  const link = `http://${home}:${PORT}/Keni-Mail.apk`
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
