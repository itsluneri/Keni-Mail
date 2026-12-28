// Windows takes the name and logo of notifications from the program itself.
// Started from source that is plain Electron, so this gives it Keni Mail's.
import { createHash } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import electron from 'electron'
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit'

const NAME = 'Keni Mail'

export async function brand(program = electron) {
  const ico = await readFile(new URL('../assets/icon.ico', import.meta.url))
  const mark = createHash('sha256').update(NAME).update(ico).digest('hex')
  const note = join(dirname(program), 'keni-mail.txt')
  if ((await readFile(note, 'utf8').catch(() => '')) === mark) return false

  const file = NtExecutable.from(await readFile(program), { ignoreCert: true })
  const parts = NtExecutableResource.from(file)
  const icons = Data.IconFile.from(ico).icons.map((one) => one.data)
  for (const { id, lang } of Resource.IconGroupEntry.fromEntries(parts.entries))
    Resource.IconGroupEntry.replaceIconsForResource(parts.entries, id, lang, icons)
  for (const info of Resource.VersionInfo.fromEntries(parts.entries)) {
    for (const language of info.getAllLanguagesForStringValues())
      info.setStringValues(language, { ProductName: NAME, FileDescription: NAME })
    info.outputToResourceEntries(parts.entries)
  }
  parts.outputResource(file)

  const next = `${program}.new`
  try {
    await writeFile(next, Buffer.from(file.generate()))
    await rename(next, program)
  } catch (error) {
    await rm(next, { force: true })
    if (['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) return false
    throw error
  }
  await writeFile(note, mark)
  return true
}

if (process.platform === 'win32' && process.argv[1]?.endsWith('brand.js')) await brand()
