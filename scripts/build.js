import { rm } from 'node:fs/promises'
import { build as bundle, context } from 'esbuild'
import { build as buildWeb } from 'vite'

const node = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  external: ['electron'],
  // Less to read at every start. Errors keep their names.
  minify: true,
  keepNames: true,
  sourcemap: true,
  logLevel: 'warning',
  loader: { '.png': 'dataurl' },
  define: { 'import.meta.url': '__importMetaUrl' },
  banner: { js: "const __importMetaUrl = require('node:url').pathToFileURL(__filename).href;" },
}

export const targets = [
  { ...node, entryPoints: ['src/main/index.ts'], outfile: 'dist/main.cjs' },
  { ...node, entryPoints: ['src/engine/index.ts'], outfile: 'dist/engine.cjs' },
  {
    ...node,
    entryPoints: ['src/engine/boot.ts'],
    outfile: 'dist/boot.cjs',
    external: ['./engine.cjs'],
  },
  {
    ...node,
    entryPoints: ['src/main/preload.ts'],
    outfile: 'dist/preload.cjs',
    banner: {},
    define: {},
  },
]

export const watch = async (onBuilt) => {
  for (const target of targets) {
    const run = await context({
      ...target,
      plugins: [{ name: 'built', setup: (it) => it.onEnd(() => onBuilt()) }],
    })
    await run.watch()
  }
}

if (process.argv[1]?.endsWith('build.js')) {
  await rm('dist', { recursive: true, force: true })
  await Promise.all([...targets.map((target) => bundle(target)), buildWeb({ logLevel: 'warn' })])
}
