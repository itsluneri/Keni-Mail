import { StyleSheet, View } from 'react-native'
import { spaced } from '../data/sense.ts'
import type { Role } from '../theme/palette.ts'
import { BIG, INSET } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Swap } from './Swap.tsx'
import { Text } from './Text.tsx'
import { useCopied } from './useCopied.ts'

/** A code in a list, small enough for a row. A tap copies it. */
export function CodeChip({ code, color = 'soft' }: { code: string; color?: Role }) {
  const theme = useTheme()
  const [copied, run] = useCopied(code)
  return (
    <View style={styles.line}>
      <Press
        label={`Copy the code ${spaced(code)}`}
        onPress={run}
        radius={17}
        held={10}
        sink={0.95}
        slop={8}
        color={copied ? theme.primary : theme[color]}
      >
        <Swap id={String(copied)} rise={8}>
          <View style={styles.chip}>
            <Icon
              name={copied ? 'check' : 'copy'}
              size={16}
              color={copied ? theme.onPrimary : theme.dim}
            />
            <Text kind="label" weight={600} color={copied ? 'onPrimary' : 'text'}>
              {copied ? 'Copied' : spaced(code)}
            </Text>
          </View>
        </Swap>
      </Press>
    </View>
  )
}

/** The same in an open mail, big enough to type it somewhere else. */
export function CodeCard({ code }: { code: string }) {
  const theme = useTheme()
  const [copied, run] = useCopied(code)
  return (
    <Press
      label={`Copy the code ${spaced(code)}`}
      onPress={run}
      radius={BIG}
      held={14}
      sink={0.98}
      color={theme.inner}
    >
      <View style={styles.card}>
        <Text kind="display" style={styles.big}>
          {spaced(code)}
        </Text>
        <Swap id={String(copied)}>
          <Icon name={copied ? 'done' : 'copy'} size={24} color={copied ? theme.text : theme.dim} />
        </Swap>
      </View>
    </Press>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row' },
  chip: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 11,
    paddingRight: 14,
  },
  card: {
    height: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: INSET + 2,
  },
  big: { letterSpacing: 1 },
})
