import { StyleSheet, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { Icon } from './Icon.tsx'
import { LOGOS, type LogoName } from './logos.ts'

/** These are written out, so they need more room to be readable. */
const WORDS = new Set<string>(['gmx', 'ionos'])

/** The sign of a mail provider, in one color so they look like one family. */
export function Logo({
  name,
  size = 22,
  color,
}: {
  name: LogoName | 'other'
  size?: number
  color: string
}) {
  if (name === 'other') return <Icon name="globe" size={size} color={color} />
  const real = WORDS.has(name) ? size * 1.45 : size
  return (
    <View style={[styles.box, { width: size, height: size }]}>
      <Svg width={real} height={real} viewBox="0 0 24 24">
        <Path d={LOGOS[name]} fill={color} />
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center' } })
