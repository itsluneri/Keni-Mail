import Animated from 'react-native-reanimated'
import { useTheme } from '../theme/theme.tsx'
import { soft } from './ease.ts'
import { Icon } from './Icon.tsx'

const TURN = soft('transform')

/** Points down, and turns over while what belongs to it is open. */
export function Arrow({ open, size = 18 }: { open: boolean; size?: number }) {
  const theme = useTheme()
  return (
    <Animated.View style={[{ transform: [{ rotate: open ? '180deg' : '0deg' }] }, TURN]}>
      <Icon name="down" size={size} color={theme.faint} />
    </Animated.View>
  )
}
