import { StyleSheet, View } from 'react-native'
import { spaced } from '../data/sense.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Swap } from './Swap.tsx'
import { Text } from './Text.tsx'
import { useCopied } from './useCopied.ts'

/** A code in a list, small enough for a row. A tap copies it. */
export function CodeChip({ code }: { code: string }) {
  const theme = useTheme()
  const [copied, run] = useCopied(code)
  return (
    <Press
      label={`Copy the code ${spaced(code)}`}
      onPress={run}
      radius={17}
      slop={6}
      color={theme.inner}
    >
      <View style={styles.chip}>
        <Swap id={String(copied)}>
          <Icon
            name={copied ? 'check' : 'copy'}
            size={16}
            color={copied ? theme.accent : theme.dim}
          />
        </Swap>
        {/* The number stays where it is, only the icon says that it was copied. */}
        <Text kind="line" weight={600} style={styles.digits}>
          {spaced(code)}
        </Text>
      </View>
    </Press>
  )
}

/** The same in an open mail, big enough to type it somewhere else. */
export function CodeCard({ code }: { code: string }) {
  const theme = useTheme()
  const [copied, run] = useCopied(code)
  return (
    <Press label={`Copy the code ${spaced(code)}`} onPress={run} radius={22} color={theme.inner}>
      <View style={styles.card}>
        <Text kind="display" style={styles.big}>
          {spaced(code)}
        </Text>
        <Swap id={String(copied)} align="flex-end">
          <View style={styles.says}>
            <Icon
              name={copied ? 'check' : 'copy'}
              size={18}
              color={copied ? theme.accent : theme.dim}
            />
            <Text kind="label" color={copied ? 'accent' : 'dim'}>
              {copied ? 'Copied' : 'Copy'}
            </Text>
          </View>
        </Swap>
      </View>
    </Press>
  )
}

const styles = StyleSheet.create({
  chip: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 11,
    paddingRight: 13,
  },
  digits: { fontVariant: ['tabular-nums'] },
  card: {
    height: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  big: { letterSpacing: 1, fontVariant: ['tabular-nums'] },
  says: { flexDirection: 'row', alignItems: 'center', gap: 7 },
})
