const PLAIN = new Set(
  `pdf txt text log md csv tsv rtf ics vcf eml json png jpg jpeg jpe gif webp heic heif avif bmp tif tiff
  mp3 m4a aac wav aif aiff flac ogg opus mp4 m4v mov webm mkv avi docx xlsx pptx odt ods odp pages numbers
  key epub zip`.split(/\s+/),
)
const RUNS = new Set(
  `exe scr com pif bat cmd msi msix msixbundle appx appinstaller vb vbs vbe js jse ws wsf wsh hta lnk url iso img
  vhd vhdx jar ps1 psm1 cpl reg apk dmg pkg mpkg xll docm dotm xlsm xltm xlam pptm ppam ppsm potm one chm rdp gadget
  application library-ms search-ms settingcontent-ms terminal command tool workflow action app scpt scptd applescript
  webloc inetloc fileloc mobileconfig sh bash zsh csh fish run bin desktop appimage deb rpm flatpakref py rb pl php
  osx prefpane kext plugin`.split(/\s+/),
)
const PAGES = new Set('html htm shtml xhtml xht mht mhtml svg'.split(' '))

export function honest(name: string) {
  const short = name.length > 600 ? name.slice(0, 400) + name.slice(-200) : name
  const clean = short
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
  let end = clean.length
  while (end > 0 && /[\s.]/.test(clean[end - 1] ?? '')) end--
  return clean.slice(0, end) || 'file'
}

export const endOf = (name: string) => {
  const clean = honest(name)
  const dot = clean.lastIndexOf('.')
  return dot > 0 ? clean.slice(dot + 1).toLowerCase() : ''
}

export const opens = (name: string) => PLAIN.has(endOf(name))
export const runs = (name: string) => RUNS.has(endOf(name))
export const isPage = (name: string) => PAGES.has(endOf(name))
