import { Text as Plain } from 'react-native'
import { useTheme } from '../theme/theme.tsx'
import { FONTS } from './Text.tsx'

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Text with the words someone searched for standing out. */
export function Marked({ text, words }: { text: string; words: string[] }) {
  const theme = useTheme()
  if (!words.length) return text
  const parts = text.split(new RegExp(`(${words.map(escape).join('|')})`, 'gi'))
  return parts.map((part, n) =>
    n % 2 ? (
      <Plain key={n} style={{ color: theme.accent, fontFamily: FONTS[600] }}>
        {part}
      </Plain>
    ) : (
      part
    ),
  )
}
