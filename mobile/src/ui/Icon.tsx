import Svg, { Path } from 'react-native-svg'
import { SHAPES, type IconName } from './icons.ts'

export type { IconName }

export function Icon({ name, size = 21, color }: { name: IconName; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={SHAPES[name]} fill={color} />
    </Svg>
  )
}
