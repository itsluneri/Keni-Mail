import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import { say, type Option } from './store.ts'
import type { DraftFile } from './types.ts'

export type Way = 'photos' | 'camera' | 'files'

/** Where something to add can come from. */
export const WAYS: (Option & { value: Way })[] = [
  { value: 'photos', text: 'Photos', icon: 'image' },
  { value: 'camera', text: 'Take a photo', icon: 'camera' },
  { value: 'files', text: 'Files', icon: 'draft' },
]

const photo = ({ uri, fileName, fileSize, mimeType }: ImagePicker.ImagePickerAsset): DraftFile => ({
  uri,
  name: fileName || 'Photo.jpg',
  size: fileSize ?? 0,
  type: mimeType ?? 'image/jpeg',
})

/** Lets someone pick. An empty list means they changed their mind. */
export async function pickFiles(way: Way): Promise<DraftFile[]> {
  try {
    if (way === 'files') {
      const { assets } = await DocumentPicker.getDocumentAsync({
        multiple: true,
        copyToCacheDirectory: false,
      })
      return (assets ?? []).map(({ name, uri, size, mimeType }) => ({
        name,
        uri,
        size: size ?? 0,
        type: mimeType ?? '',
      }))
    }
    if (way === 'photos') {
      const { assets } = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
      })
      return (assets ?? []).map(photo)
    }
    const { granted } = await ImagePicker.requestCameraPermissionsAsync()
    if (!granted) {
      say('Android doesn’t allow the camera for this app')
      return []
    }
    const { assets } = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
    return (assets ?? []).map(photo)
  } catch {
    say('That didn’t work')
    return []
  }
}
