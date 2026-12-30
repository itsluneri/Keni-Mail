import type { Ref } from 'react'
import { StyleSheet, View, type TextInputProps } from 'react-native'
import { INSET } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Input } from './Input.tsx'
import { Text, typeOf } from './Text.tsx'
import type { InputRef } from './refs.ts'

/** A line to type into, with its name on top. Stands in a `Group`. */
export function Field({
  label,
  ref,
  ...rest
}: TextInputProps & { label: string; ref?: Ref<InputRef> }) {
  const theme = useTheme()
  return (
    <View style={styles.field}>
      <Text kind="small" color="dim">
        {label}
      </Text>
      <Input
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={theme.faint}
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
        style={[styles.input, typeOf('strong', 400), rest.style]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: INSET - 2, paddingTop: 10, paddingBottom: 9, gap: 1 },
  input: { minHeight: 26, padding: 0, outlineWidth: 0 },
})
