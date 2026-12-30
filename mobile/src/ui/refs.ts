import type { ComponentRef } from 'react'
import type { ScrollView, TextInput, View } from 'react-native'

export type ViewRef = ComponentRef<typeof View>
export type InputRef = ComponentRef<typeof TextInput>
export type ScrollRef = ComponentRef<typeof ScrollView>

/** Puts the cursor somewhere. Browsers have another name for it. */
export function cursorTo(field: InputRef | null, at: number) {
  const { setSelection, setSelectionRange } = (field ?? {}) as Partial<
    Record<'setSelection' | 'setSelectionRange', (start: number, end: number) => void>
  >
  const go = setSelection ?? setSelectionRange
  go?.call(field, at, at)
}
