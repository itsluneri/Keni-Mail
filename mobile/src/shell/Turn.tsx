import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaFrame } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { TURN } from '../theme/motion.ts'

type Page = { id: string; children: ReactNode }

/**
 * One page makes room for the next: the new one comes from the side it stands on, and pushes the old
 * one out. That keeps its content and its place until it is gone.
 */
export function Turn({
  id,
  order,
  children,
}: {
  id: string
  /** Where it stands in the row of pages. */
  order: number
  children: ReactNode
}) {
  const [now, setNow] = useState({ id, order, way: 1, children, old: null as Page | null })
  if (now.id !== id)
    setNow({
      id,
      order,
      way: order >= now.order ? 1 : -1,
      children,
      old: { id: now.id, children: now.children },
    })
  else if (now.children !== children || now.order !== order) setNow({ ...now, order, children })
  const gone = (which: string) =>
    setNow((all) => (all.old?.id === which ? { ...all, old: null } : all))
  const pages: Page[] = [...(now.old ? [now.old] : []), { id: now.id, children: now.children }]
  return pages.map((one) => (
    <Side
      key={one.id}
      here={one.id === now.id}
      way={now.way}
      still={!now.old}
      onGone={() => gone(one.id)}
    >
      {one.children}
    </Side>
  ))
}

function Side({
  here,
  way,
  still,
  onGone,
  children,
}: {
  here: boolean
  way: number
  still: boolean
  onGone: () => void
  children: ReactNode
}) {
  const { width } = useSafeAreaFrame()
  const at = useSharedValue(still ? 0 : way)
  useEffect(() => {
    at.set(
      withTiming(here ? 0 : -way, TURN, (finished) => {
        'worklet'
        if (finished && !here) scheduleOnRN(onGone)
      }),
    )
    // Only coming and going start a movement.
  }, [here])
  const look = useAnimatedStyle(() => ({ transform: [{ translateX: width * at.get() }] }))
  return (
    <Animated.View
      aria-hidden={!here}
      importantForAccessibility={here ? 'auto' : 'no-hide-descendants'}
      style={[StyleSheet.absoluteFill, { pointerEvents: here ? 'auto' : 'none' }, look]}
    >
      {children}
    </Animated.View>
  )
}

/** The same for pages that stay: whoever comes back to one finds it the way they left it. */
export function Stay({
  on,
  pages,
}: {
  on: string
  pages: { id: string; draw: () => ReactNode }[]
}) {
  const order = (id: string) => pages.findIndex((one) => one.id === id)
  const [now, setNow] = useState({ on, way: 1, seen: [on] })
  if (now.on !== on)
    setNow({
      on,
      way: order(on) > order(now.on) ? 1 : -1,
      seen: now.seen.includes(on) ? now.seen : [...now.seen, on],
    })
  return pages.map(
    ({ id, draw }) =>
      now.seen.includes(id) && (
        <Staying key={id} here={id === now.on} way={now.way} still={now.seen.length === 1}>
          {draw()}
        </Staying>
      ),
  )
}

function Staying({
  here,
  way,
  still,
  children,
}: {
  here: boolean
  way: number
  /** It is the first page of all, and just there. */
  still: boolean
  children: ReactNode
}) {
  const { width } = useSafeAreaFrame()
  const at = useSharedValue(still ? 0 : way)
  const resting = useRef(still)
  useLayoutEffect(() => {
    if (resting.current) {
      resting.current = false
      return
    }
    if (here) at.set(way)
    at.set(withTiming(here ? 0 : -way, TURN))
    // Only coming and going start a movement.
  }, [here])
  const look = useAnimatedStyle(() => ({
    opacity: Math.abs(at.get()) > 0.999 ? 0 : 1,
    transform: [{ translateX: width * at.get() }],
  }))
  return (
    <Animated.View
      aria-hidden={!here}
      importantForAccessibility={here ? 'auto' : 'no-hide-descendants'}
      style={[StyleSheet.absoluteFill, { pointerEvents: here ? 'auto' : 'none' }, look]}
    >
      {children}
    </Animated.View>
  )
}
