import { Hct, argbFromHex, hexFromArgb } from '@material/material-color-utilities'

/** Everything is a plain gray, from black to white. Only `accent` has a color. */
const DARK = {
  /** Behind everything. */
  page: '#0A0A0A',
  /** A raised sheet with a round top, for reading and writing. */
  panel: '#181818',
  /** Cards on the page. */
  card: '#1F1F1F',
  /** Cards inside a panel. */
  inner: '#242424',
  /** Round buttons on the page. */
  raised: '#2F2F2F',
  /** Buttons on a card. */
  soft: '#333333',
  /** What is chosen right now. */
  chosen: '#323232',
  text: '#F3F3F3',
  dim: '#9A9A9A',
  faint: '#6E6E6E',
  /** Hairlines. */
  line: '#FFFFFF14',
  /** The one thing to do. */
  primary: '#F1F1F1',
  onPrimary: '#121212',
  error: '#FF8A80',
  onError: '#2C0906',
  note: '#303030',
  onNote: '#F3F3F3',
}

export type Neutral = Record<keyof typeof DARK, string>

const LIGHT: Neutral = {
  page: '#F0F0F0',
  panel: '#FFFFFF',
  card: '#FFFFFF',
  inner: '#F3F3F3',
  raised: '#FFFFFF',
  soft: '#ECECEC',
  chosen: '#E1E1E1',
  text: '#151515',
  dim: '#696969',
  faint: '#9C9C9C',
  line: '#00000012',
  primary: '#151515',
  onPrimary: '#FFFFFF',
  error: '#C3271B',
  onError: '#FFFFFF',
  note: '#1D1D1D',
  onNote: '#F5F5F5',
}

export type Accent = { accent: string; onAccent: string }
export type Role = keyof Neutral | keyof Accent

export const neutral = (dark: boolean): Neutral => (dark ? DARK : LIGHT)

/** The accent, worked out from one color so it can be read on both themes. */
export function accentOf(seed: string, dark: boolean): Accent {
  const { hue, chroma } = Hct.fromInt(argbFromHex(seed))
  return {
    accent: hexFromArgb(Hct.from(hue, Math.max(chroma, 60), dark ? 68 : 45).toInt()),
    onAccent: dark ? '#0A0A0A' : '#FFFFFF',
  }
}

/** `#rrggbb` with an opacity from 0 to 1. */
export const alpha = (color: string, part: number) =>
  `${color}${Math.round(part * 255)
    .toString(16)
    .padStart(2, '0')}`
