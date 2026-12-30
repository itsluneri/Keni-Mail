import { StyleSheet, UIManager, View } from 'react-native'
import { Stack } from 'react-native-screens/experimental'

const KNOWN = UIManager.hasViewManagerConfig('RNSStackHost')

/**
 * Listens to Android’s Back gesture. Since Android 16 the system only asks those who have signed up
 * for it, and Expo Go still waits to be told the old way, so `BackHandler` never hears of it and the
 * app just closes. This empty page nobody sees is signed up. While `on` is false Back leaves the app.
 */
export function Back({ on, onBack }: { on: boolean; onBack: () => void }) {
  if (!KNOWN) return null
  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      collapsable={false}
      style={styles.out}
    >
      <Stack.Host>
        <Stack.Screen
          screenKey="back"
          activityMode="attached"
          preventNativeDismiss={on}
          onNativeDismissPrevented={onBack}
        />
      </Stack.Host>
    </View>
  )
}

const styles = StyleSheet.create({
  out: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    opacity: 0,
    pointerEvents: 'none',
  },
})
