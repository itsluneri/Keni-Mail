// Runs the finished engine with nothing but what a phone’s JavaScript has, asked on a real one. Node has much more,
// and a test that uses that by accident finds nothing wrong where the phone stops working.
import { readFileSync } from 'node:fs'

const HAS =
  'setTimeout clearTimeout setInterval clearInterval setImmediate clearImmediate queueMicrotask TextDecoder TextEncoder AbortController AbortSignal URL URLSearchParams Blob FormData fetch Headers Response Request performance atob btoa console Promise Map Set WeakMap WeakSet WeakRef Object Array String Number Boolean Symbol BigInt Date RegExp Math JSON Error TypeError RangeError SyntaxError Function Proxy Reflect Intl ArrayBuffer DataView Uint8Array Int8Array Uint16Array Int16Array Uint32Array Int32Array Float32Array Float64Array Uint8ClampedArray BigInt64Array BigUint64Array parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent encodeURI decodeURI NaN Infinity undefined'.split(
    ' ',
  )
const NOT = ['Buffer', 'crypto', 'MessageChannel', 'structuredClone', 'require', 'module', 'navigator', 'EventEmitter']

const world = Object.fromEntries(HAS.map((name) => [name, globalThis[name]]))
world.globalThis = world
// React Native only puts this much into it.
world.process = { env: {} }

// On a phone a piece of some bytes is always the plain kind, no matter what it was cut out of.
const cut = Uint8Array.prototype.subarray
Uint8Array.prototype.subarray = function subarray(...args) {
  return Object.setPrototypeOf(cut.apply(this, args), Uint8Array.prototype)
}

const code = readFileSync(new URL('../engine/dist/engine.js', import.meta.url), 'utf8')
const at = code.lastIndexOf('export {')
const given = code
  .slice(at + 8, code.indexOf('}', at))
  .split(',')
  .map((one) => one.trim())
  .filter(Boolean)
  .map((one) => {
    const [own, name = own] = one.split(' as ')
    return `${name}: ${own}`
  })
const run = new Function(
  ...['globalThis', 'global', 'self', 'window', 'process', ...NOT],
  `${code.slice(0, at)}\nreturn { ${given.join(', ')} }`,
)
export const core = run(world, world, world, undefined, world.process)
