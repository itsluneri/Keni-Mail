// Animations run on a thread of their own on the phone. A function without 'worklet' can’t be
// called there and takes the whole app down, while a browser doesn’t mind. This finds such calls.
const { readdirSync, readFileSync } = require('node:fs')
const { join } = require('node:path')
const babel = require('@babel/core')

const root = join(__dirname, '..')
/** Those from the libraries that may be called there. */
const FINE = new Set(
  'withSpring withTiming withDelay withSequence withRepeat interpolate interpolateColor scheduleOnRN cancelAnimation measure scrollTo'.split(
    ' ',
  ),
)

const files = readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })
  .filter((one) => one.isFile() && /\.tsx?$/.test(one.name))
  .map((one) => join(one.parentPath, one.name))

// Our own functions that say they are worklets.
const own = new Set()
for (const file of files)
  for (const found of readFileSync(file, 'utf8').matchAll(
    /function (\w+)\([^)]*\)[^{]*\{\s*'worklet'/g,
  ))
    own.add(found[1])

let worklets = 0
const wrong = []
for (const file of files) {
  const { code } = babel.transformFileSync(file, {
    cwd: root,
    configFile: false,
    babelrc: false,
    presets: ['babel-preset-expo'],
    caller: { name: 'metro', platform: 'android', engine: 'hermes', bundler: 'metro' },
  })
  for (const [, text] of code.matchAll(/\bcode:\s*("(?:[^"\\]|\\.)*")/g)) {
    worklets++
    const body = JSON.parse(text)
    const kept = /let\s*\[([^\]]*)\]\s*=\s*this\.__closure/.exec(body)?.[1].split(',') ?? []
    for (const name of kept.map((one) => one.trim()).filter(Boolean))
      if (
        new RegExp(`(?<![.\\w$])${name.replace(/\$/g, '\\$')}\\(`).test(body) &&
        !FINE.has(name) &&
        !own.has(name)
      )
        wrong.push(`${file.slice(root.length + 1)}: ${name}() is called in an animation`)
  }
}
console.log(`${worklets} worklets, ${wrong.length} wrong`)
for (const one of new Set(wrong)) console.log(one)
process.exitCode = wrong.length || !worklets ? 1 : 0
