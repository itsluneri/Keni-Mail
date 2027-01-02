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
}

/** Expo Go doesn’t have it, so there can’t be any mail there. */
const wire = requireOptionalNativeModule<Wire>('KeniNet')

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

export const phone: (() => Promise<Phone>) | null = wire ? start : null
/** The same connections, for the sync with the computer. */
export const lines = wire
