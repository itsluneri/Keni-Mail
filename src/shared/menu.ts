import type { Role, Settings } from './types.ts'

export type MenuBox = {
  key: string
  label: string
  icon: string
  count: number
  current: boolean
}

export type MenuAccount = { id: number; label: string; count: number; current: boolean }

export type MenuState = {
  signedIn: boolean
  composing: boolean
  typing: boolean
  picked: number
  unread: boolean
  starred: boolean
  place: Role | null
  undo: boolean
  boxes: (MenuBox | null)[]
  folders: MenuBox[]
  accounts: MenuAccount[]
  look: Pick<Settings, 'theme' | 'layout' | 'senders' | 'images'> | null
}

export const NOTHING: MenuState = {
  signedIn: false,
  composing: false,
  typing: false,
  picked: 0,
  unread: false,
  starred: false,
  place: null,
  undo: false,
  boxes: [],
  folders: [],
  accounts: [],
  look: null,
}
