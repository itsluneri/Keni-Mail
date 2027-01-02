/** The same grays and the same blue as on the computer. */
const LIGHT = {
  /** Behind everything: the accounts stand on it. */
  page: '#F4F4F5',
  /** The white sheet with the mail on it. */
  sheet: '#FFFFFF',
  /** Cards and fields on the sheet. */
  inner: '#F4F4F5',
  /** What is chosen right now, and quiet buttons. */
  soft: '#E4E4E7',
  /** A row while a finger is on it. */
  held: '#F4F4F5',
  /** Rows that were picked. */
  pick: '#E9EDFC',
  /** Behind the icon of the page one is on, and behind buttons that come second. */
  tone: '#DCE3FB',
  onTone: '#1332D3',
  /** A sheet from below, and the cards on it. */
  base: '#F4F4F5',
  card: '#FFFFFF',
  text: '#171717',
  /** Mail that was read, and everything that only explains. */
  dim: '#7B7B84',
  faint: '#9A9AA3',
  /** Between two rows. */
  line: '#F0F0F2',
  /** Around a card. */
  rim: '#E4E4E7',
  /** The arrow at the edge while one goes back. */
  float: '#FFFFFF',
  /** The one thing to do. */
  primary: '#171717',
  onPrimary: '#FFFFFF',
  /** Dots and links. */
  accent: '#1332D3',
  /** A link on something dark. */
  action: '#AEBEFF',
  /** Switches and checks, with something white on them. */
  fill: '#1332D3',
  onFill: '#FFFFFF',
  off: '#D4D4D8',
  error: '#DC2626',
  errorRim: '#F1B3AF',
  danger: '#DC2626',
  onDanger: '#FFFFFF',
  gold: '#EDA50A',
  /** What lies behind a sheet. */
  veil: '#18181B',
}

export type Role = keyof typeof LIGHT
export type Palette = Record<Role, string>

const DARK: Palette = {
  page: '#0B0B0D',
  sheet: '#17171A',
  inner: '#222226',
  soft: '#323238',
  held: '#1F1F23',
  pick: '#1F2747',
  tone: '#2A3563',
  onTone: '#C3CEFF',
  base: '#17171A',
  card: '#232327',
  text: '#F4F4F5',
  dim: '#9A9AA3',
  faint: '#77777F',
  line: '#242428',
  rim: '#2E2E33',
  float: '#323238',
  primary: '#F4F4F5',
  onPrimary: '#171717',
  accent: '#8A9EFF',
  action: '#1332D3',
  fill: '#3F5CF5',
  onFill: '#FFFFFF',
  off: '#45454C',
  error: '#FF8079',
  errorRim: '#5E2B2A',
  danger: '#DC2626',
  onDanger: '#FFFFFF',
  gold: '#F0B429',
  veil: '#000000',
}

export const palette = (dark: boolean) => (dark ? DARK : LIGHT)

/** Labels and files: a light ground, and a dark word on it. In the dark it is the other way around. */
const TINTS = {
  gray: ['#EDEDF0', '#52525B', '#2C2C31', '#C4C4CB'],
  red: ['#FDEAE8', '#C4281B', '#3D1D1B', '#FF9A92'],
  orange: ['#FDEEDD', '#B0500A', '#3B2612', '#FFB073'],
  yellow: ['#FBF1CC', '#856000', '#352B0E', '#EBC64F'],
  green: ['#E3F5E8', '#1A7839', '#17301F', '#7ED59B'],
  teal: ['#DDF4F0', '#0B7468', '#12302C', '#6FD3C5'],
  blue: ['#E6EBFD', '#1332D3', '#1F2747', '#9FB0FF'],
  purple: ['#EFE9FD', '#683CCE', '#2B2145', '#C0A8FF'],
} as const
export type Tint = keyof typeof TINTS

export function tintOf(name: Tint, dark: boolean) {
  const [ground, word, darkGround, darkWord] = TINTS[name]
  return dark ? { ground: darkGround, word: darkWord } : { ground, word }
}

/** `#rrggbb` with an opacity from 0 to 1. */
export const alpha = (color: string, part: number) =>
  `${color}${Math.round(part * 255)
    .toString(16)
    .padStart(2, '0')}`
