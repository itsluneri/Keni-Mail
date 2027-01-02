import { ScrollView, StyleSheet, View } from 'react-native'
import type { Role } from '../theme/palette.ts'
import { SIDE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { tick } from './buzz.ts'
import { Icon, type IconName } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Text } from './Text.tsx'

/** Small switches in one line that can be pushed sideways. Any number of them can be on. */
export function Chips({
  options,
  on,
  onTurn,
  wrap,
  ground = 'inner',
}: {
  options: readonly { value: string; text: string; icon: IconName }[]
  on: string[]
  onTurn: (value: string) => void
  /** They go on in the next line instead. */
  wrap?: boolean
  /** The color of one that is off. */
  ground?: Role
}) {
  const theme = useTheme()
  const chips = options.map(({ value, text, icon }) => {
    const here = on.includes(value)
    const front = here ? 'onTone' : 'text'
    return (
      <Press
        key={value}
        role="checkbox"
        state={{ checked: here }}
        radius={18}
        slop={5}
        color={theme[here ? 'tone' : ground]}
        ink={theme[front]}
        onPress={() => {
          tick()
          onTurn(value)
        }}
      >
        <View style={styles.chip}>
          <Icon name={icon} size={16} color={here ? theme.onTone : theme.dim} />
          <Text kind="label" color={front}>
            {text}
          </Text>
        </View>
      </Press>
    )
  })
  if (wrap) return <View style={styles.wrap}>{chips}</View>
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.line}
    >
      {chips}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  line: { gap: 6, paddingHorizontal: SIDE },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14 },
})
