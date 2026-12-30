// Expo Go never downloads a file again whose name it knows. With `--no-dev` Expo calls the app
// `bundle` every time, so a phone would show the first version it ever got forever. This gives it a
// new name whenever something in the app has changed.
const { createHash } = require('node:crypto')
const { readdirSync, statSync } = require('node:fs')
const { join, resolve } = require('node:path')

const root = resolve(__dirname, '..')
const PARTS = ['src', 'assets', 'index.ts', 'app.json', 'metro.config.js', 'package-lock.json']
const OLD = '"key":"bundle"'

function look(path, hash) {
  const about = statSync(path)
  if (!about.isDirectory()) return hash.update(`${path} ${about.mtimeMs} ${about.size}\n`)
  for (const name of readdirSync(path).sort()) look(join(path, name), hash)
}

function version() {
  // The fast and the slow way to start make different files out of the same code.
  const hash = createHash('sha256').update(process.argv.slice(2).join(' '))
  for (const part of PARTS) look(join(root, part), hash)
  return hash.digest('hex').slice(0, 16)
}

try {
  const { ExpoGoManifestHandlerMiddleware: Manifest } = require(
    join(
      root,
      'node_modules/@expo/cli/build/src/start/server/middleware/ExpoGoManifestHandlerMiddleware.js',
    ),
  )
  const encode = Manifest.prototype.encodeFormDataAsync
  Manifest.prototype.encodeFormDataAsync = function (parts) {
    const { stringifiedManifest: text } = parts
    if (!text.includes(OLD)) console.warn('The phone may show an old version, see scripts/fresh.js')
    const now = text.replace(OLD, `"key":"bundle-${version()}"`)
    return encode.call(this, { ...parts, stringifiedManifest: now })
  }
} catch (error) {
  console.warn('The phone may show an old version, see scripts/fresh.js:', error.message)
}
