import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useTheme } from '../theme/theme.tsx'
import { pop } from './ease.ts'
import { Icon } from './Icon.tsx'

/** An empty circle that fills when something is chosen or done. */
export function Ring({ on }: { on: boolean }) {
  const theme = useTheme()
  return (
    <View style={[styles.ring, { borderColor: theme.faint }]}>
      <Animated.View
        style={[
          styles.full,
          {
            backgroundColor: theme.primary,
            opacity: on ? 1 : 0,
            transform: [{ scale: on ? 1 : 0.3 }],
          },
          POP,
        ]}
      >
        <Icon name="check" size={16} color={theme.onPrimary} />
      </Animated.View>
    </View>
  )
}

const POP = pop('opacity')

const styles = StyleSheet.create({
  ring: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5 },
  full: {
    position: 'absolute',
    left: -1.5,
    top: -1.5,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
