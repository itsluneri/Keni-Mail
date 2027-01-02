import { gcm } from '@noble/ciphers/aes.js'
import { requireOptionalNativeModule } from 'expo'
import { getRandomBytes } from 'expo-crypto'
import { Directory, File, Paths } from 'expo-file-system'
import * as SecureStore from 'expo-secure-store'
import { openDatabaseSync } from 'expo-sqlite'
import { fetch } from 'expo/fetch'
import { Linking } from 'react-native'
import { base64, bytes, fromUtf8, utf8 } from './bytes.ts'
import type { Core, Phone } from './core.ts'
import { computer } from './computer.ts'
import type { Device, News } from './update.ts'

type Wire = {
  open(host: string, port: number, secure: boolean): Promise<number>
  secure(id: number, host: string): Promise<void>
  read(id: number): Promise<Uint8Array | null>
  write(id: number, data: Uint8Array): Promise<void>
  close(id: number): Promise<void>
  listen(port: number): Promise<{ id: number; port: number }>
  accept(id: number): Promise<number | null>
  lookup(host: string): Promise<string[]>
  records(host: string, type: number): Promise<Uint8Array>
  mailApp(): Promise<MailApp>
  aboutApp(id: string): Promise<void>
  appNow(): Promise<{ version: string; code: number }>
  mayInstall(): Promise<boolean>
  askInstall(): Promise<void>
  costs(): Promise<boolean>
  wrongWith(path: string, sum: string, code: number): Promise<string>
  near(host: string, port: number, path: string): Promise<string>
  nearLoad(host: string, port: number, path: string, to: string, size: number): Promise<void>
  install(path: string): Promise<'done' | 'no' | 'failed'>
}
/** Who opens mail links. With `ask` nobody was chosen yet. */
export type MailApp = { who: 'keni' | 'other' | 'ask'; name: string; id: string }

/** Expo Go doesn’t have it, so there can’t be any mail there. */
const wire = requireOptionalNativeModule<Wire>('KeniNet')

export const mailApp = async (): Promise<MailApp | null> => (await wire?.mailApp()) ?? null
export const aboutApp = async (id: string) => void (await wire?.aboutApp(id))

const uri = (path: string) => `file://${path.split('/').map(encodeURIComponent).join('/')}`
const pathOf = (from: string) =>
  decodeURIComponent(from.replace(/^file:\/\//, '')).replace(/\/$/, '')
const home = () => `${pathOf(Paths.document.uri)}/mail`

const isFolder = (path: string) => new Directory(uri(path)).exists
const files = {
  exists: (path: string) => new File(uri(path)).exists || isFolder(path),
  read: (path: string) => new File(uri(path)).bytes(),
  async write(path: string, data: Uint8Array) {
    const file = new File(uri(path))
    if (!file.exists) file.create({ intermediates: true })
    await file.write(data)
  },
  size: (path: string) => new File(uri(path)).size ?? 0,
  list: (path: string) =>
    isFolder(path) ? new Directory(uri(path)).list().map((one) => one.name) : [],
  remove: (path: string) =>
    (isFolder(path) ? new Directory(uri(path)) : new File(uri(path))).delete(),
  folder(path: string) {
    const folder = new Directory(uri(path))
    if (!folder.exists) folder.create({ intermediates: true })
  },
  async copy(from: string, to: string) {
    await files.write(to, await files.read(from))
  },
}

/* Sign-ins lie in the database encrypted. The key for them is in the safe of the phone. */

const KEY = 'keni.mail.key'
let key: Promise<Uint8Array> | undefined
const keyOf = () =>
  (key ??= (async () => {
    const kept = await SecureStore.getItemAsync(KEY)
    if (kept) return bytes(kept)
    const made = getRandomBytes(32)
    await SecureStore.setItemAsync(KEY, base64(made), {
      // Mail is looked for while the phone is locked too, but this never leaves the phone.
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
    })
    return made
  })())

async function encrypt(text: string) {
  const nonce = getRandomBytes(12)
  const sealed = gcm(await keyOf(), nonce).encrypt(utf8(text))
  return `${base64(nonce)}.${base64(sealed)}`
}
async function decrypt(text: string) {
  const [nonce = '', sealed = ''] = text.split('.')
  return fromUtf8(gcm(await keyOf(), bytes(nonce)).decrypt(bytes(sealed)))
}

const MOST_PICTURE = 6_000_000

async function start(): Promise<Phone> {
  const core = require('../../engine/dist/engine.js') as Core
  return {
    core,
    given: {
      dir: home(),
      encrypt,
      decrypt,
      openPath: (path) => new File(uri(path)).preview(),
      platform: {
        wire,
        files,
        random: (count: number) => getRandomBytes(count),
        fetch,
        database(path: string) {
          const at = path.lastIndexOf('/')
          return openDatabaseSync(
            path.slice(at + 1),
            { enableChangeListener: false },
            path.slice(0, at),
          )
        },
      },
    },
    openUrl: (url) => void Linking.openURL(url).catch(() => {}),
    uri,
    folder: (name) => `${home()}/${name}`,
    async carry(from, folder, name) {
      const clean =
        name
          .replace(/[/\\:*?"<>|\u0000-\u001f]/g, ' ')
          .trim()
          .slice(-120) || 'File'
      const path = `${home()}/out/${folder}/${clean}`
      await files.write(path, await new File(from).bytes())
      return { path, size: files.size(path) }
    },
    async fetchPicture(address) {
      try {
        // Android only loads encrypted pages, and nearly every server has both.
        const answer = await fetch(address.replace(/^http:/i, 'https:'), { credentials: 'omit' })
        const type = answer.headers.get('content-type')?.split(';')[0] ?? ''
        if (!answer.ok || !type.startsWith('image/')) return ''
        if (Number(answer.headers.get('content-length')) > MOST_PICTURE) return ''
        const data = new Uint8Array(await answer.arrayBuffer())
        return data.length > MOST_PICTURE ? '' : `data:${type};base64,${base64(data)}`
      } catch {
        return ''
      }
    },
    async keep(all) {
      const folder = await Directory.pickDirectoryAsync().catch(() => null)
      if (!folder) return false
      for (const { path, name, type } of all) {
        const file = folder.createFile(name, type || 'application/octet-stream')
        await file.write(await files.read(path))
      }
      return true
    },
  }
}

/* New versions of the app. They lie on a page that everybody can see, and nobody is told who looks. */

const PAGE = 'https://github.com/itsluneri/Keni-Mail-Downloads/releases/download/phone'
/** Only for trying it out with a page on a computer. */
const page = () =>
  ((__DEV__ || process.env.EXPO_PUBLIC_TRY) && (globalThis as { keniPage?: string }).keniPage) ||
  PAGE
const fresh = () => `${pathOf(Paths.cache.uri)}/update`
const fileOf = ({ file }: News) => `${fresh()}/${file}`

export type Installer = Device & {
  may(): Promise<boolean>
  ask(): Promise<void>
  install(news: News): Promise<'done' | 'no' | 'failed'>
}

const installer = (by: Wire): Installer => ({
  now: () => by.appNow(),
  async news() {
    const answer = await fetch(`${page()}/phone.json`, {
      credentials: 'omit',
      headers: { 'cache-control': 'no-cache' },
    })
    if (answer.status === 404) return null
    if (!answer.ok) throw new Error(`The page says ${answer.status}.`)
    return answer.json()
  },
  async near() {
    const at = await computer()
    // It can only be in the wifi.
    if (!at || (await by.costs())) return null
    return JSON.parse(await by.near(at.host, at.port, '/phone.json')) as unknown
  },
  async load(news, near, tell) {
    files.folder(fresh())
    const at = near ? await computer() : null
    if (at) {
      const look = setInterval(() => tell(files.size(fileOf(news)) / news.size), 250)
      const { host, port } = at
      return by
        .nearLoad(host, port, `/${news.file}`, fileOf(news), news.size)
        .finally(() => clearInterval(look))
    }
    await File.createDownloadTask(`${page()}/${news.file}`, new File(uri(fileOf(news))), {
      onProgress: ({ bytesWritten }) => tell(bytesWritten / news.size),
    }).downloadAsync()
  },
  has: (news) => files.exists(fileOf(news)) && files.size(fileOf(news)) === news.size,
  wrong: (news) => by.wrongWith(fileOf(news), news.sha256, news.code),
  clear() {
    if (isFolder(fresh())) files.remove(fresh())
  },
  costs: () => by.costs(),
  may: () => by.mayInstall(),
  ask: () => by.askInstall(),
  install: (news) => by.install(fileOf(news)),
})
export const updates: Installer | null = wire ? installer(wire) : null

export const phone: (() => Promise<Phone>) | null = wire ? start : null
/** The same connections, for the sync with the computer. */
export const lines = wire
