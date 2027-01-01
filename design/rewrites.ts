import type { Rewrite } from '../src/shared/types.ts'
import type { SignName } from './signs.tsx'

/** What the AI can do with a text. */
export const REWRITES: [how: Rewrite, name: string, icon: SignName][] = [
  ['fix', 'Fix spelling', 'check'],
  ['short', 'Shorter', 'scissors'],
  ['kind', 'Friendlier', 'heart'],
  ['formal', 'More formal', 'briefcase'],
]
