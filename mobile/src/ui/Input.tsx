import type { Ref } from 'react'
import { Platform, TextInput, type TextInputProps, type TextStyle } from 'react-native'
import { useTheme } from '../theme/theme.tsx'
import type { InputRef } from './refs.ts'

/** Browsers draw a frame around the field one types in. */
const BARE = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as TextStyle

/** Something to type into, in our colors. */
export function Input({ ref, style, ...rest }: TextInputProps & { ref?: Ref<InputRef> }) {
  const theme = useTheme()
  return (
    <TextInput
      ref={ref}
      placeholderTextColor={theme.dim}
      selectionColor={theme.accent}
      cursorColor={theme.text}
      {...rest}
      style={[{ color: theme.text }, BARE, style]}
    />
  )
}
