import type { Color, FolderKey } from './types.ts'

export const COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
] as const

export const ICONS = [
  'folder',
  'briefcase',
  'home',
  'building',
  'bank',
  'receipt',
  'wallet',
  'cart',
  'gift',
  'plane',
  'car',
  'map',
  'ticket',
  'book',
  'school',
  'music',
  'camera',
  'film',
  'game',
  'code',
  'rocket',
  'tools',
  'bulb',
  'heart',
  'users',
  'paw',
  'leaf',
  'coffee',
  'food',
  'trophy',
  'lock',
  'fire',
] as const

export type FolderIcon = (typeof ICONS)[number]

export const isIcon = (text: string): text is FolderIcon => ICONS.some((one) => one === text)

export const isColor = (text: string): text is Color =>
  text === '' || COLORS.some((one) => one === text)

export const folderKey = (accountId: number, path: string): FolderKey => `f:${accountId}:${path}`

export const cleanFolder = (name: string) =>
  name
    .slice(0, 300)
    .replace(/[\p{Cc}"\\%*]/gu, '')
    .split('/')
    .map((part) => part.trim().slice(0, 60).trim())
    .filter(Boolean)
    .slice(0, 6)
    .join(' / ')
