// Builds the app for a phone: node scripts/apk.js. What it needs lies in one folder outside of the project,
// with the key that signs the app. Updates only work with the same key.
const { execFileSync, spawnSync } = require('node:child_process')
const { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } = require('node:fs')
const { dirname, join, resolve } = require('node:path')

const here = resolve(__dirname, '..')
const tools = process.env.KENI_ANDROID ?? 'C:\\dev\\android-tools'
/** Windows can’t deal with long paths, and the ones in here get very long. So it is built in a copy close to the top. */
const work = process.env.KENI_BUILD ?? 'C:\\kb'

const java = readdirSync(join(tools, 'jdk')).find((one) => one.startsWith('jdk'))
if (!java) throw new Error(`There is no Java in ${tools}.`)
const env = {
  ...process.env,
  JAVA_HOME: join(tools, 'jdk', java),
  ANDROID_HOME: join(tools, 'sdk'),
  GRADLE_USER_HOME: join(tools, 'gradle'),
  NODE_ENV: 'production',
  // Gradle calls Node by its name.
  PATH: `${dirname(process.execPath)};${process.env.PATH}`,
}

execFileSync(process.execPath, [join(__dirname, 'engine.js'), '--force'], { stdio: 'inherit' })

/** `exact` also takes away what isn’t in the project anymore. Folders that are built in keep what was built. */
function copy(name, exact) {
  const { status } = spawnSync(
    'robocopy',
    [
      join(here, name),
      join(work, name),
      exact ? '/MIR' : '/E',
      '/MT:16',
      '/R:1',
      '/W:1',
      '/NFL',
      '/NDL',
      '/NJH',
      '/NJS',
      '/NP',
    ],
    { stdio: 'inherit' },
  )
  // Up to 7 only says what was done.
  if (status === null || status > 7) throw new Error(`${name} couldn’t be copied.`)
}
mkdirSync(work, { recursive: true })
for (const name of ['src', 'assets', 'engine', 'scripts']) copy(name, true)
for (const name of ['modules', 'node_modules']) copy(name, false)
const before = existsSync(join(work, 'app.json')) ? statSync(join(work, 'app.json')).mtimeMs : 0
for (const one of readdirSync(here, { withFileTypes: true }))
  if (one.isFile()) copyFileSync(join(here, one.name), join(work, one.name))

// Icons, permissions and the name come from app.json.
if (!existsSync(join(work, 'android')) || statSync(join(here, 'app.json')).mtimeMs > before)
  execFileSync(
    process.execPath,
    [
      join(work, 'node_modules', 'expo', 'bin', 'cli'),
      'prebuild',
      '-p',
      'android',
      '--no-install',
      '--clean',
    ],
    { cwd: work, env: { ...env, CI: '1' }, stdio: 'inherit' },
  )

const tasks = process.argv.slice(2)
const { status } = spawnSync(
  join(work, 'android', 'gradlew.bat'),
  [
    ...(tasks.length ? tasks : ['assembleRelease']),
    // Every phone of the last years has this kind of chip. The test phone on a computer needs x86_64.
    `-PreactNativeArchitectures=${process.env.KENI_CHIP ?? 'arm64-v8a'}`,
    // Names that would get longer than Windows can take are shortened then.
    '-Pexpo.android.cmakeObjectPathMax=240',
    '--console=plain',
  ],
  { cwd: join(work, 'android'), env, stdio: 'inherit', shell: true },
)
if (status) process.exit(status)
if (!tasks.length) {
  const made = join(work, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk')
  const out = join(here, 'dist', 'Keni-Mail.apk')
  mkdirSync(dirname(out), { recursive: true })
  copyFileSync(made, out)
  console.log(`${out}, ${Math.round(statSync(out).size / 1024 / 1024)} MB`)
}
