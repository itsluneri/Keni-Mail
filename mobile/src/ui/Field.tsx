import type { Ref } from 'react'
import { StyleSheet, View, type TextInputProps } from 'react-native'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Input } from './Input.tsx'
import { Text, typeOf } from './Text.tsx'
import type { InputRef } from './refs.ts'

/** A card to fill in, with its name on top. Stands in a `Group`. */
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
        style={[styles.input, typeOf('strong'), rest.style]}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  field: { paddingHorizontal: SIDE + 2, paddingTop: 11, paddingBottom: 10, gap: 1 },
  input: { minHeight: 28, padding: 0, outlineWidth: 0 },
})
