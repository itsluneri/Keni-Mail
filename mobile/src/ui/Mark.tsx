import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated from 'react-native-reanimated'
import { pop } from './ease.ts'

/** Something small at the end of a line that pops in and shrinks away, and makes room for itself. */
export function Mark({ on, width, children }: { on: boolean; width: number; children: ReactNode }) {
  return (
    <Animated.View
      style={[
        styles.mark,
        { width: on ? width : 0, opacity: on ? 1 : 0, transform: [{ scale: on ? 1 : 0 }] },
        POP,
      ]}
    >
      {children}
    </Animated.View>
  )
}

const POP = pop('width', 'opacity')
const styles = StyleSheet.create({ mark: { alignItems: 'flex-end' } })
