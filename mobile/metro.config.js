const { getDefaultConfig } = require('expo/metro-config')
const { resolve, sep } = require('node:path')
require('./scripts/fresh.js')

// The mail engine comes from the desktop app. Made again whenever something in there has changed.
require('node:child_process').execFileSync(
  process.execPath,
  [resolve(__dirname, 'scripts', 'engine.js')],
  { stdio: 'inherit' },
)

const config = getDefaultConfig(__dirname)

// The desktop app one folder up has its own React. Nothing here may come from there.
const outside = (resolve(__dirname, '..', 'node_modules') + sep).replace(
  /[\\/.*+?^${}()|[\]]/g,
  '\\$&',
)
config.watchFolders = []
config.resolver.nodeModulesPaths = [resolve(__dirname, 'node_modules')]
config.resolver.blockList = [config.resolver.blockList ?? []]
  .flat()
  .concat(new RegExp(`^${outside}`))

module.exports = config
