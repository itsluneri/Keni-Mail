// Gets a finished app ready for the downloads page: node scripts/news.js. It uploads nothing. Phones look at
// phone.json, which lies in a release of its own called "phone" in the repo of the downloads. That one has to be
// a pre-release, or the computer app takes it for its own newest version. The app goes up first, phone.json last.
const { createHash } = require('node:crypto')
const {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs')
const { join, resolve } = require('node:path')

const here = resolve(__dirname, '..')
const read = (name) => JSON.parse(readFileSync(join(here, name), 'utf8'))
const { version, android } = read('app.json').expo
const notes = read('news.json')[version]
if (!notes?.length) throw new Error(`news.json doesn’t say what is new in ${version}.`)

const made = process.argv[2] ?? join(here, 'dist', 'Keni-Mail.apk')
const out = process.argv[3] ?? join(here, 'dist', 'phone')
const data = readFileSync(made)
const file = `Keni-Mail-${version}.apk`
mkdirSync(out, { recursive: true })
for (const old of ['phone.json', ...readdirSync(out).filter((one) => one.endsWith('.apk'))])
  rmSync(join(out, old), { force: true })
copyFileSync(made, join(out, file))
const news = {
  version,
  code: android.versionCode,
  file,
  size: data.length,
  sha256: createHash('sha256').update(data).digest('hex'),
  notes,
}
writeFileSync(join(out, 'phone.json'), `${JSON.stringify(news, null, 2)}\n`)
console.log(`${out}: ${file} and phone.json`)
