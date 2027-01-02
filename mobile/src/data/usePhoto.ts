import { useEffect, useState } from 'react'
import type { ImageSourcePropType } from 'react-native'
import { source } from './store.ts'
import type { Attachment } from './types.ts'

/** Bigger ones only come when somebody taps on them. */
const MOST = 12_000_000
const there = new Map<string, string>()

export const isPhoto = (file: Attachment) =>
  /^image\/(jpe?g|png|webp|gif|heic|heif)$/i.test(file.type) && file.size < MOST

/** What a picture in a mail looks like, once it is on the phone. */
export function usePhoto(file: Attachment): ImageSourcePropType | undefined {
  const [uri, setUri] = useState(there.get(file.id) ?? '')
  useEffect(() => {
    if (there.has(file.id)) return
    let stale = false
    source.file(file).then(
      (got) => {
        there.set(file.id, got)
        if (!stale) setUri(got)
      },
      () => {},
    )
    return () => {
      stale = true
    }
  }, [file])
  return uri ? { uri } : undefined
}
