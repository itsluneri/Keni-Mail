import { Children, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import type { Role } from '../theme/palette.ts'
import { BIG, SEAM, SIDE, SMALL } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Text } from './Text.tsx'

type Props = {
  icon?: IconName | undefined
  /** Stands in place of the icon. */
  sign?: ReactNode
  title: string
  text?: string | undefined
  /** What was chosen here. It stands below the name, in blue. */
  value?: string | undefined
  /** What stands at the end: a short text, or a switch. */
  end?: ReactNode
  /** One of several that is chosen right now. */
  on?: boolean | undefined
  onPress?: () => void
  danger?: boolean | undefined
}

/** One line on a card: in a sheet, or in the settings. */
export function Item({ icon, sign, title, text, value, end, on, onPress, danger }: Props) {
  const theme = useTheme()
  const front: Role = danger ? 'error' : 'text'
  const more = text || value
  const inside = (
    <View style={styles.item}>
      {(sign || icon) && (
        <View style={styles.sign}>
          {sign ?? (
            <Icon name={icon!} size={22} color={theme[danger ? 'error' : on ? 'accent' : 'dim']} />
          )}
        </View>
      )}
      <View style={styles.words}>
        <Text kind="strong" color={on ? 'accent' : front} numberOfLines={1}>
          {title}
        </Text>
        {!!more && (
          <Text kind="label" weight={value ? 500 : 400} color={value ? 'accent' : 'dim'}>
            {more}
          </Text>
        )}
      </View>
      {typeof end === 'string' ? <Text color="dim">{end}</Text> : end}
      {on && <Icon name="check" size={21} color={theme.accent} />}
    </View>
  )
  if (!onPress) return inside
  return (
    <Press
      onPress={onPress}
      ink={theme[front]}
      label={more ? `${title}, ${more}` : title}
      state={on === undefined ? undefined : { selected: on }}
    >
      {inside}
    </Press>
  )
}

/** Cards that belong together: round on the outside, nearly square where they touch. */
export function Group({
  title,
  color = 'card',
  children,
}: {
  title?: string
  color?: Role
  children: ReactNode
}) {
  const theme = useTheme()
  const cards = Children.toArray(children)
  return (
    <View style={styles.group}>
      {!!title && (
        <Text kind="label" weight={600} color="dim" style={styles.title} accessibilityRole="header">
          {title}
        </Text>
      )}
      {cards.map((one, n) => {
        const over = n ? SMALL : BIG
        const under = n < cards.length - 1 ? SMALL : BIG
        return (
          <View
            key={n}
            style={[
              styles.card,
              {
                backgroundColor: theme[color],
                borderTopLeftRadius: over,
                borderTopRightRadius: over,
                borderBottomLeftRadius: under,
                borderBottomRightRadius: under,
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
  card: { overflow: 'hidden', borderCurve: 'continuous' },
  item: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: SIDE + 2,
    paddingVertical: 10,
  },
  sign: { width: 26, alignItems: 'center' },
  words: { flex: 1, gap: 1 },
  title: { paddingHorizontal: SIDE + 2, paddingBottom: 7 },
})
