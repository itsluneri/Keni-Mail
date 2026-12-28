import { enableCompileCache, flushCompileCache } from 'node:module'

/** Keeps the engine’s code ready to run between starts, which halves the time it takes to load. */
const cache = process.env.KENI_CACHE
if (cache) {
  enableCompileCache(cache)
  setTimeout(flushCompileCache, 4000).unref()
}

require('./engine.cjs')
