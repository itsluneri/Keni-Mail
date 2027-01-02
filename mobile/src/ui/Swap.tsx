import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { between, MOVE } from '../theme/motion.ts'

type Align = 'center' | 'flex-start' | 'flex-end' | 'stretch'

/** When `id` changes the old one is gone before the new one comes, so they never lie on each other. */
export function Swap({
  id,
  rise = 0,
  align = 'center',
  style,
  children,
}: {
  id: string
  /** For numbers: how far the new one comes from below. */
  rise?: number
  align?: Align
  style?: StyleProp<ViewStyle>
  children: ReactNode
}) {
  const [now, setNow] = useState({ id, turn: 0, children, old: null as ReactNode })
  if (now.id !== id) setNow({ id, turn: now.turn + 1, children, old: now.children })
  else if (now.children !== children) setNow({ ...now, children })
  return (
    <Animated.View style={style}>
      <Side key={now.turn} still={now.turn === 0} rise={rise} align={align}>
        {now.children}
      </Side>
      {now.old && (
        <Side key={`old${now.turn}`} leaving rise={rise} align={align}>
          {now.old}
        </Side>
      )}
    </Animated.View>
  )
}

function Side({
  still,
  leaving,
  rise,
  align,
  children,
}: {
  still?: boolean
  leaving?: boolean
  rise: number
  align: Align
  children: ReactNode
}) {
  const part = useSharedValue(still ? 1 : 0)
  useEffect(() => {
    part.set(withTiming(1, MOVE))
  }, [part])
  const look = useAnimatedStyle(() => {
    const p = leaving ? 1 - between(part.get(), 0, 0.5) : between(part.get(), 0.5, 1)
    return { opacity: p, transform: [{ translateY: rise * (1 - p) * (leaving ? -1 : 1) }] }
  })
  return (
    <Animated.View
      aria-hidden={!!leaving}
      importantForAccessibility={leaving ? 'no-hide-descendants' : 'auto'}
      style={[{ alignItems: align }, leaving && styles.old, look]}
    >
      {children}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  old: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
})
