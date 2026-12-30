import type { Ref } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import type { Role } from '../theme/palette.ts'
import { ROUND } from '../theme/space.ts'
import { useTheme } from '../theme/theme.tsx'
import { Icon, type IconName } from './Icon.tsx'
import { Loader } from './Loader.tsx'
import { Press, type Corners } from './Press.tsx'
import { Swap } from './Swap.tsx'
import { Text } from './Text.tsx'
import type { ViewRef } from './refs.ts'

const LOOKS = {
  main: ['primary', 'onPrimary'],
  soft: ['soft', 'text'],
} as const satisfies Record<string, [Role, Role]>

export const LOW = 36

type ButtonProps = {
  text: string
  look?: keyof typeof LOOKS
  onPress: () => void
  disabled?: boolean
  /** As high as the round buttons. */
  tall?: boolean
  style?: StyleProp<ViewStyle>
  ref?: Ref<ViewRef>
}

/** A round button with a word on it. */
export function Button({ text, look = 'soft', onPress, disabled, tall, style, ref }: ButtonProps) {
  const theme = useTheme()
  const [back, front] = LOOKS[look]
  const height = tall ? ROUND : LOW
  return (
    <Press
      {...(ref ? { ref } : {})}
      onPress={onPress}
      radius={height / 2}
      held={12}
      sink={0.95}
      slop={6}
      color={theme[back]}
      ink={theme[front]}
      disabled={!!disabled}
      style={[disabled && styles.off, style]}
    >
      <View style={[styles.button, { height, paddingHorizontal: tall ? 20 : 16 }]}>
        <Text kind="label" weight={look === 'main' ? 600 : 500} color={front} numberOfLines={1}>
          {text}
        </Text>
      </View>
    </Press>
  )
}

/** The one thing to do on a page, as wide as the page. */
export function Wide({
  text,
  busy,
  onPress,
}: {
  text: string
  /** It is being done right now. */
  busy?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Press
      label={text}
      onPress={onPress}
      disabled={!!busy}
      radius={26}
      held={16}
      sink={0.98}
      color={theme.primary}
      ink={theme.onPrimary}
    >
      <Swap id={text} rise={10}>
        <View style={styles.wide}>
          {busy && <Loader now size={26} color={theme.onPrimary} />}
          <Text kind="strong" weight={600} color="onPrimary" numberOfLines={1}>
            {text}
          </Text>
        </View>
      </Swap>
    </Press>
  )
}

export type Tool = {
  icon: IconName
  label: string
  onPress: () => void
  /** Turned on. */
  on?: boolean
  disabled?: boolean
}

/** A round button with an icon. */
export function Round({
  icon,
  label,
  onPress,
  on,
  disabled,
  color = 'raised',
  size = ROUND,
  radius = size / 2,
}: Tool & { color?: Role; size?: number; radius?: number | Corners }) {
  const theme = useTheme()
  const front = on ? theme.onPrimary : theme.text
  return (
    <Press
      label={label}
      onPress={onPress}
      radius={radius}
      held={14}
      sink={0.9}
      slop={(48 - size) / 2}
      color={on ? theme.primary : theme[color]}
      ink={front}
      {...(on === undefined ? {} : { state: { selected: on } })}
      disabled={!!disabled}
      style={{ width: size, height: size }}
    >
      <View style={[styles.center, disabled && styles.off]}>
        <Swap id={`${icon}${!!on}`}>
          <Icon name={icon} color={front} />
        </Swap>
      </View>
    </Press>
  )
}

/** An icon that can be tapped, without anything around it. */
export function IconButton({
  icon,
  label,
  onPress,
  color = 'dim',
}: {
  icon: IconName
  label: string
  onPress: () => void
  color?: Role
}) {
  const theme = useTheme()
  return (
    <Press
      label={label}
      onPress={onPress}
      radius={22}
      held={14}
      sink={0.88}
      ink={theme[color]}
      style={styles.bare}
    >
      <View style={styles.center}>
        <Swap id={icon}>
          <Icon name={icon} color={theme[color]} />
        </Swap>
      </View>
    </Press>
  )
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
  wide: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 10 },
  bare: { width: ROUND, height: ROUND },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.38 },
})
