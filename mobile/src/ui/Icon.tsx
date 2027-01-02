import Svg, { Path } from 'react-native-svg'
import { SHAPES, type IconName } from './icons.ts'

export type { IconName }

export function Icon({ name, size = 21, color }: { name: IconName; size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {SHAPES[name].map(({ d, even, flip, line }) => (
        <Path
          key={d}
          d={d}
          {...(line
            ? {
                fill: 'none',
                stroke: color,
                strokeWidth: line,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
              }
            : { fill: color })}
          {...(even ? { fillRule: 'evenodd' } : {})}
          {...(flip ? { transform: 'matrix(-1 0 0 1 24 0)' } : {})}
        />
      ))}
    </Svg>
  )
}
