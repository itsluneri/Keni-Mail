import type { Ref } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import type { Role } from '../theme/palette.ts'
import { ROUND } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Press } from './Press.tsx'
import { Swap } from './Swap.tsx'
import { Text } from './Text.tsx'
import type { ViewRef } from './refs.ts'

const LOOKS = {
  /** The one thing to do. */
  main: ['fill', 'onFill'],
  /** What comes second. */
  soft: ['tone', 'onTone'],
  quiet: ['soft', 'text'],
  danger: ['danger', 'onDanger'],
  /** Only words. */
  bare: [undefined, 'dim'],
} as const satisfies Record<string, [Role | undefined, Role]>

type ButtonProps = {
  text: string
  icon?: IconName
  look?: keyof typeof LOOKS
  onPress: () => void
  disabled?: boolean
  /** As wide as what it stands in. */
  wide?: boolean
  style?: StyleProp<ViewStyle>
  ref?: Ref<ViewRef>
}

/** A button with a word on it. */
export function Button({
  text,
  icon,
  look = 'soft',
  onPress,
  disabled,
  wide,
  style,
  ref,
}: ButtonProps) {
  const theme = useTheme()
  const [back, front] = LOOKS[look]
  return (
    <Press
      {...(ref ? { ref } : {})}
      onPress={onPress}
      label={text}
      radius={28}
      slop={4}
      {...(back ? { color: theme[back] } : {})}
      ink={theme[front]}
      disabled={!!disabled}
      // Its height is fixed, or Android stretches it as far as there is room around it.
      style={[styles.high, wide && styles.wide, disabled && styles.off, style]}
    >
      <View style={[styles.button, wide && styles.wide]}>
        {icon && <Icon name={icon} size={18} color={theme[front]} />}
        <Text kind={wide ? 'strong' : 'label'} weight={600} color={front} numberOfLines={1}>
          {text}
        </Text>
      </View>
    </Press>
  )
}

/** An icon that can be tapped, without anything around it. */
export function IconButton({
  icon,
  label,
  onPress,
  color = 'text',
  size = 22,
  disabled,
}: {
  icon: IconName
  label: string
  onPress: () => void
  color?: Role
  size?: number
  disabled?: boolean
}) {
  const theme = useTheme()
  return (
    <Press
      label={label}
      onPress={onPress}
      radius={ROUND / 2}
      ink={theme[color]}
      disabled={!!disabled}
      style={[styles.bare, disabled && styles.off]}
    >
      <View style={styles.center}>
        <Swap id={`${icon}${color}`}>
          <Icon name={icon} size={size} color={theme[color]} />
        </Swap>
      </View>
    </Press>
  )
}

const styles = StyleSheet.create({
  button: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 19,
  },
  high: { height: 42 },
  wide: { height: 56 },
  bare: { width: ROUND, height: ROUND },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.38 },
})
