import { Children, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Role } from '../theme/palette.ts'
import { BIG, INSET, SEAM, SMALL } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Text } from './Text.tsx'

type Props = {
  icon?: IconName
  title: string
  text?: string
  /** What stands at the end: a short text, or a switch. */
  end?: ReactNode
  on?: boolean
  onPress?: () => void
  danger?: boolean
  low?: boolean
}

/** One line in a menu or in the settings. */
export function Item({ icon, title, text, end, on, onPress, danger, low }: Props) {
  const theme = useTheme()
  const front: Role = danger ? 'error' : 'text'
  const inside = (
    <View style={[styles.item, low && styles.low]}>
      {icon && <Icon name={icon} color={theme[front]} />}
      <View style={styles.words}>
        <Text kind="strong" weight={on ? 500 : 400} color={front} numberOfLines={1}>
          {title}
        </Text>
        {!!text && (
          <Text color="dim" numberOfLines={2}>
            {text}
          </Text>
        )}
      </View>
      {typeof end === 'string' ? <Text color="dim">{end}</Text> : end}
    </View>
  )
  if (!onPress) return inside
  return (
    <Press
      onPress={onPress}
      ink={theme[front]}
      {...(on ? { color: theme.chosen } : {})}
      {...(on === undefined ? {} : { state: { selected: on } })}
      style={styles.grow}
    >
      {inside}
    </Press>
  )
}

/** Cards that belong together: round on the outside, nearly square where they touch. */
export function Group({ color = 'card', children }: { color?: Role; children: ReactNode }) {
  const theme = useTheme()
  const cards = Children.toArray(children)
  return (
    <View style={styles.group}>
      {cards.map((one, n) => {
        const top = n ? SMALL : BIG
        const bottom = n < cards.length - 1 ? SMALL : BIG
        return (
          <View
            key={n}
            style={[
              styles.card,
              {
                backgroundColor: theme[color],
                borderTopLeftRadius: top,
                borderTopRightRadius: top,
                borderBottomLeftRadius: bottom,
                borderBottomRightRadius: bottom,
              },
            ]}
          >
            {one}
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: SEAM },
  card: { overflow: 'hidden' },
  grow: { flexGrow: 1 },
  item: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: INSET - 2,
    paddingVertical: 8,
  },
  low: { minHeight: 50 },
  words: { flex: 1 },
})
