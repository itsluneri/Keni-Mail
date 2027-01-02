// Puts the mail engine of the desktop app into one file the phone can run: engine/dist/engine.js.
// What the computer gives it (connections, files, the database) comes from engine/node instead.
const { existsSync, mkdirSync, statSync, readdirSync } = require('node:fs')
const { createRequire } = require('node:module')
const { join, resolve } = require('node:path')

const here = resolve(__dirname, '..')
const desktop = resolve(here, '..')
const out = join(here, 'engine', 'dist', 'engine.js')

const node = (name) => join(here, 'engine', 'node', `${name}.ts`)
const PLACES = {
  stream: node('stream'),
  'stream/promises': node('stream'),
  events: node('events'),
  net: node('net'),
  tls: node('tls'),
  'dns/promises': node('dns'),
  crypto: node('crypto'),
  buffer: node('buffer'),
  sqlite: node('sqlite'),
  fs: node('fs'),
  'fs/promises': node('fs-promises'),
  path: node('path'),
  string_decoder: require.resolve('string_decoder/', { paths: [here] }),
  ...Object.fromEntries(
    [
      'os',
      'util',
      'url',
      'http',
      'https',
      'zlib',
      'child_process',
      'module',
      'timers/promises',
    ].map((name) => [name, node('small')]),
  ),
}

const phone = {
  name: 'phone',
  setup(build) {
    build.onResolve({ filter: /^(node:)?[a-z_]+(\/promises)?$/ }, ({ path, importer }) => {
      const name = path.replace(/^node:/, '')
      if (name === 'pino') return { path: node('quiet') }
      if (name === 'socks') return { path: node('small') }
      // Nodemailer asks the old way, with functions that are called at the end.
      if (name === 'dns') return { path: node(/nodemailer/.test(importer) ? 'dns-old' : 'dns') }
      // The package of the same name is meant by our own files.
      if (name === 'events' && importer.includes('engine')) return { path: PLACES.events }
      return PLACES[name] ? { path: PLACES[name] } : undefined
    })
    build.onResolve({ filter: /^buffer\/$/ }, () => ({
      path: join(here, 'node_modules', 'buffer', 'index.js'),
    }))
    build.onResolve({ filter: /^process\/?$/ }, () => ({
      path: join(here, 'engine', 'node', 'process.cjs'),
    }))
    build.onResolve({ filter: /^events\/$/ }, () => ({
      path: join(here, 'node_modules', 'events', 'events.js'),
    }))
    build.onResolve({ filter: /^\.\/(ai|mate|servers|phone)\.ts$/ }, () => ({ path: node('none') }))
  },
}

async function build() {
  const { build: bundle } = createRequire(join(desktop, 'package.json'))('esbuild')
  mkdirSync(join(here, 'engine', 'dist'), { recursive: true })
  return bundle({
    entryPoints: [join(here, 'engine', 'index.ts')],
    outfile: out,
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    conditions: ['import', 'module', 'default'],
    target: 'es2022',
    inject: [join(here, 'engine', 'globals.ts')],
    define: { global: 'globalThis' },
    nodePaths: [join(here, 'node_modules'), join(desktop, 'node_modules')],
    external: ['expo-sqlite'],
    minifySyntax: true,
    keepNames: true,
    legalComments: 'none',
    logLevel: 'warning',
    plugins: [phone],
    metafile: true,
  })
}

const newest = (folder) =>
  readdirSync(folder, { withFileTypes: true }).reduce((last, one) => {
    if (one.name === 'dist') return last
    const path = join(folder, one.name)
    return Math.max(last, one.isDirectory() ? newest(path) : statSync(path).mtimeMs)
  }, 0)

/** Whether something has changed since the last time. */
function old() {
  if (!existsSync(out)) return true
  // The copy the app is built in has no desktop app next to it, but the finished engine.
  if (!existsSync(join(desktop, 'src', 'engine'))) return false
  const made = statSync(out).mtimeMs
  return (
    [join(desktop, 'src', 'engine'), join(desktop, 'src', 'shared'), join(here, 'engine')].some(
      (folder) => newest(folder) > made,
    ) || statSync(__filename).mtimeMs > made
  )
}

module.exports = { build, old }

if (require.main === module)
  void (async () => {
    if (!process.argv.includes('--force') && !old()) return
    const { metafile } = await build()
    if (process.argv.includes('--parts'))
      for (const [path, { bytesInOutput }] of Object.entries(
        Object.values(metafile.outputs)[0].inputs,
      )
        .sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput)
        .slice(0, 14))
        console.log(Math.round(bytesInOutput / 1024), path)
    const size = Object.values(metafile.outputs)[0].bytes
    console.log(`Mail engine ready, ${Math.round(size / 1024)} KB`)
  })().catch((error) => {
    console.error(error.message)
    // Somebody may be in the middle of something over there. The last one that worked is good enough.
    if (process.argv.includes('--force') || !existsSync(out)) process.exit(1)
    console.error('Going on with the mail engine from before.')
  })
