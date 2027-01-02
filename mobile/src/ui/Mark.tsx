import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useLogo } from '../data/useLogo.ts'
import { useTheme } from '../theme/theme.tsx'
import { quick, soft } from './ease.ts'
import { Icon } from './Icon.tsx'
import { Brand } from './Logo.tsx'

const SHOW = quick('opacity')
const SIZE = 24

/**
 * What stands in front of a mail: the logo of a company with a dot while it is new, only the dot for
 * people, or the shield for a mail that isn’t safe. While mails are picked a circle takes its place.
 */
export function Mark({
  site,
  fresh,
  risky,
  picking,
  picked,
  under,
}: {
  site: string
  fresh: boolean
  risky: boolean
  picking: boolean
  picked: boolean
  /** What lies below it, for the edge around the dot. */
  under: string
}) {
  const theme = useTheme()
  const logo = useLogo(risky ? '' : site)
  const sign = risky || !!logo
  return (
    <View style={styles.mark}>
      <Animated.View style={[styles.middle, { opacity: picking ? 0 : 1 }, SHOW]}>
        {risky ? (
          <Icon name="warning" size={SIZE} color={theme.error} />
        ) : (
          sign && <Brand site={site} size={SIZE} />
        )}
        <Animated.View
          style={[
            sign ? styles.corner : styles.dot,
            { backgroundColor: theme.accent, borderColor: under, opacity: fresh ? 1 : 0 },
            SHOW,
          ]}
        />
      </Animated.View>
      <Animated.View style={[styles.middle, { opacity: picking ? 1 : 0 }, SHOW]}>
        <Ring on={picked} />
      </Animated.View>
    </View>
  )
}

const FILL = soft('borderWidth')

/** An empty circle. Chosen, its edge grows until it is full, and the check shows on it. */
export function Ring({ on }: { on: boolean }) {
  const theme = useTheme()
  return (
    <View style={styles.ring}>
      <View
        style={[
          StyleSheet.absoluteFill,
          styles.round,
          { borderWidth: 1.5, borderColor: theme.off },
        ]}
      />
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.round,
          { borderColor: theme.fill, borderWidth: on ? 11 : 0 },
          FILL,
        ]}
      />
      <Animated.View style={[{ opacity: on ? 1 : 0 }, SHOW]}>
        <Icon name="check" size={15} color={theme.onFill} />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  mark: { width: SIZE, height: SIZE },
  middle: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  corner: {
    position: 'absolute',
    right: -5,
    top: -5,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
  },
  ring: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: 11 },
})
