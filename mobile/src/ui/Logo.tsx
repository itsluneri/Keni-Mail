import { Image, StyleSheet, View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { useLogo } from '../data/useLogo.ts'
import { bytes, fromUtf8 } from '../data/bytes.ts'
import { alpha } from '../theme/palette.ts'
import { useTheme } from '../theme/theme.tsx'
import { BRANDS } from './brands.ts'
import { Icon } from './Icon.tsx'

/** Some sites have a drawing, which a phone can’t show like a photo. */
const drawing = (src: string) =>
  fromUtf8(bytes(src.slice(src.indexOf(',') + 1))).replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/gi, '')

/** The logo of whoever sent a mail. */
export function Brand({ site, size }: { site: string; size: number }) {
  const theme = useTheme()
  const logo = useLogo(site)
  if (!logo) return null
  const light = logo.tone === 'light'
  // Some are only a dark sign and need something bright behind them at night.
  const ground = light ? '#1C1C1E' : theme.dark && logo.tone !== 'whole' ? '#FFFFFF' : undefined
  const edge = light || ground ? size * 0.13 : 0
  return (
    <View
      style={[
        styles.logo,
        { width: size, height: size, borderRadius: size * 0.3, padding: edge },
        !!ground && { backgroundColor: ground },
      ]}
    >
      {logo.src.startsWith('data:image/svg') ? (
        <SvgXml
          xml={drawing(logo.src)}
          width={size - edge * 2}
          height={size - edge * 2}
          onError={() => {}}
        />
      ) : (
        <Image
          source={{ uri: logo.src }}
          resizeMode="contain"
          style={{ width: size - edge * 2, height: size - edge * 2 }}
        />
      )}
      {logo.tone === 'whole' && (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.edge,
            { borderRadius: size * 0.3, borderColor: alpha(theme.text, 0.14) },
          ]}
        />
      )}
    </View>
  )
}

export type Maker = keyof typeof BRANDS | 'icloud' | 'other'
/** These fill a whole card, the others are only a sign. */
const WHOLE = new Set<Maker>(['gmx', 'webde', 'migadu', 'icloud', 'yahoo', 'ionos'])

/** The logo of whoever one has a mailbox at. */
export function MakerLogo({ of, size = 24 }: { of: Maker; size?: number }) {
  const theme = useTheme()
  if (of === 'other') return <Icon name="globe" size={size} color={theme.dim} />
  const box = { width: size, height: size, borderRadius: WHOLE.has(of) ? size * 0.28 : 0 }
  if (of === 'icloud')
    return (
      <Image
        source={require('../../assets/icloud.png')}
        style={box}
        accessibilityIgnoresInvertColors
      />
    )
  // Resend has a black sign, which nobody would see at night.
  const xml = of === 'resend' && theme.dark ? BRANDS[of].replace('#000', '#fff') : BRANDS[of]
  return (
    <View style={[styles.logo, box]}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  )
}

const ENDS: [ends: RegExp, maker: Maker][] = [
  [/@(gmail|googlemail)\./, 'gmail'],
  [/@(outlook|hotmail|live|msn)\./, 'outlook'],
  [/@(icloud|me|mac)\.com$/, 'icloud'],
  [/@gmx\./, 'gmx'],
  [/@web\.de$/, 'webde'],
  [/@(yahoo|ymail)\./, 'yahoo'],
  [/@fastmail\./, 'fastmail'],
]
/** Who an address belongs to, as far as one can see that. */
export const makerOf = (address: string): Maker =>
  ENDS.find(([ends]) => ends.test(address.toLowerCase()))?.[1] ?? 'other'

const styles = StyleSheet.create({
  logo: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  edge: { borderWidth: StyleSheet.hairlineWidth, borderCurve: 'continuous' },
})
