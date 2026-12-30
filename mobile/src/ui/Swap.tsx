import { useEffect, useState, type ReactNode } from 'react'
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { between, fade } from '../theme/motion.ts'

type Align = 'center' | 'flex-start' | 'flex-end'

/** Lets one thing fade into another when `id` changes. */
export function Swap({
  id,
  rise = 0,
  align = 'center',
  style,
  children,
}: {
  id: string
  /** How far the new one comes up from below. 0 lets it grow instead. */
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
    part.set(withSpring(1, fade.slow))
  }, [part])
  const look = useAnimatedStyle(() => {
    const p = leaving ? between(part.get(), 0, 0.35) : between(part.get(), 0.3, 1)
    const away = leaving ? p : 1 - p
    return {
      opacity: 1 - away,
      transform: [
        { translateY: rise * away * (leaving ? -0.5 : 1) },
        { scale: rise ? 1 : 1 - 0.3 * away },
      ],
    }
  })
  return (
    <Animated.View
      {...(leaving
        ? { 'aria-hidden': true, importantForAccessibility: 'no-hide-descendants' as const }
        : {})}
      style={[{ alignItems: align }, leaving && styles.old, look]}
    >
      {children}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  old: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, pointerEvents: 'none' },
})
