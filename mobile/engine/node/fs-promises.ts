import { platform } from '../platform.ts'

const missing = (path: string) =>
  Object.assign(new Error(`There is no ${path}`), { code: 'ENOENT' })

export async function readFile(path: string, how?: string | { encoding?: string }) {
  const { files } = platform()
  if (!files.exists(path)) throw missing(path)
  const data = Buffer.from(await files.read(path))
  const encoding = typeof how === 'string' ? how : how?.encoding
  return encoding ? data.toString(encoding as BufferEncoding) : data
}
export async function writeFile(path: string, data: string | Uint8Array) {
  await platform().files.write(
    path,
    typeof data === 'string' ? new Uint8Array(Buffer.from(data)) : new Uint8Array(data),
  )
}
export const mkdir = async (path: string) => platform().files.folder(path)
export const chmod = async () => {}
export const copyFile = async (from: string, to: string) => platform().files.copy(from, to)
export const readdir = async (path: string) => platform().files.list(path)
export const realpath = async (path: string) => path
export async function rm(path: string, { force = false }: { force?: boolean } = {}) {
  const { files } = platform()
  if (files.exists(path)) files.remove(path)
  else if (!force) throw missing(path)
}
export const unlink = (path: string) => rm(path)
export async function stat(path: string) {
  const { files } = platform()
  if (!files.exists(path)) throw missing(path)
  const size = files.size(path)
  return { size, isFile: () => true, isDirectory: () => false, mtimeMs: 0 }
}
export async function rename(from: string, to: string) {
  await copyFile(from, to)
  platform().files.remove(from)
}
export default { readFile, writeFile, mkdir, chmod, copyFile, readdir, realpath, rm, unlink, stat, rename }
