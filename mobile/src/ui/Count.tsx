import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import type { Role } from '../theme/palette.ts'
import { soft } from './ease.ts'
import { Swap } from './Swap.tsx'
import { Text, type Kind } from './Text.tsx'

const WIDE = soft('width')

/** A number that rolls up when it grows and down when it shrinks. What stands behind it moves along. */
export function Count({
  value,
  kind,
  weight,
  color = 'text',
}: {
  value: number
  kind: Kind
  weight?: 400 | 500 | 600
  color?: Role
}) {
  const [{ now, up }, setNow] = useState({ now: value, up: true })
  if (now !== value) setNow({ now: value, up: value > now })
  const [wide, setWide] = useState(0)
  const look = { kind, color, numberOfLines: 1, ...(weight ? { weight } : {}) }
  return (
    <Animated.View style={[wide > 0 && { width: wide }, WIDE]}>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.measure}>
        <Text
          {...look}
          onLayout={(event) => setWide(Math.ceil(event.nativeEvent.layout.width) + 1)}
        >
          {value}
        </Text>
      </View>
      <Swap
        id={String(value)}
        rise={up ? 14 : -14}
        align="flex-start"
        style={wide > 0 && { width: wide }}
      >
        <Text {...look}>{value}</Text>
      </Swap>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  // Wide enough for any number, or a longer one would be measured inside of a shorter one.
  measure: { position: 'absolute', width: 160, flexDirection: 'row', opacity: 0 },
})
