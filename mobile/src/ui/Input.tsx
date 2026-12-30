import type { Ref } from 'react'
import { TextInput, type TextInputProps } from 'react-native'
import { useTheme } from '../theme/theme.tsx'
import type { InputRef } from './refs.ts'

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
      style={[{ color: theme.text }, style]}
    />
  )
}
