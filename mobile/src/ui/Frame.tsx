import { useState } from 'react'
import { StyleSheet } from 'react-native'
import WebView from 'react-native-webview'
import { FIT } from '../data/html.ts'
import { openLink } from '../data/links.ts'

/** A mail with a look of its own. It is as high as what is in it, and can’t go anywhere. */
export function Frame({ page, onHigh }: { page: string; onHigh: (high: number) => void }) {
  const [high, setHigh] = useState(0)
  // Android ends what draws it when it needs the memory. Then it is drawn once more.
  const [turn, setTurn] = useState(0)
  return (
    <WebView
      key={turn}
      onRenderProcessGone={() => setTurn((n) => n + 1)}
      source={{ html: page }}
      originWhitelist={['*']}
      // Only for the line that measures it. The mail itself isn’t allowed to run anything.
      injectedJavaScript={FIT}
      onMessage={({ nativeEvent: { data } }) => {
        const next = Number(data)
        if (!next) return
        setHigh(next)
        onHigh(next)
      }}
      onShouldStartLoadWithRequest={({ url }) => {
        if (url.startsWith('about:')) return true
        if (/^(https?|mailto|tel):/i.test(url)) openLink(url)
        return false
      }}
      scrollEnabled={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      domStorageEnabled={false}
      allowFileAccess={false}
      cacheEnabled={false}
      incognito
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      style={[styles.frame, { height: Math.max(high, 60) }]}
    />
  )
}

const styles = StyleSheet.create({
  // Not quite solid: Android draws it wrongly otherwise while the page it is on moves.
  frame: { width: '100%', opacity: 0.99, backgroundColor: 'transparent' },
})
