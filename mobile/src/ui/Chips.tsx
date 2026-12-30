import { ScrollView, StyleSheet, View } from 'react-native'
import { EDGE } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { tick } from './buzz.ts'
import { Icon, type IconName } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Swap } from './Swap.tsx'
import { Text } from './Text.tsx'

const HIGH = 38

/** Small switches in one line that can be pushed sideways. Any number of them can be on. */
export function Chips({
  options,
  on,
  onTurn,
}: {
  options: { value: string; short: string; icon: IconName }[]
  on: string[]
  onTurn: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <ScrollView
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.line}
    >
      {options.map(({ value, short, icon }) => {
        const here = on.includes(value)
        const front = here ? 'onPrimary' : 'text'
        return (
          <Press
            key={value}
            role="checkbox"
            state={{ checked: here }}
            radius={HIGH / 2}
            held={12}
            sink={0.95}
            slop={5}
            color={here ? theme.primary : theme.raised}
            ink={theme[front]}
            onPress={() => {
              tick()
              onTurn(value)
            }}
          >
            <View style={styles.chip}>
              <Swap id={String(here)}>
                <Icon name={here ? 'check' : icon} size={17} color={theme[front]} />
              </Swap>
              <Text kind="label" color={front}>
                {short}
              </Text>
            </View>
          </Press>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  line: { gap: 8, paddingHorizontal: EDGE },
  chip: {
    height: HIGH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 13,
    paddingRight: 16,
  },
})
