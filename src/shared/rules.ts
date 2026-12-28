import { ADDRESS } from './draft.ts'
import type { Address, Category } from './types.ts'

/** What to do with new mail. Everything that’s filled in at the top has to fit. */
export type Rule = {
  id: number
  /** 0 is every account. */
  accountId: number
  on: boolean
  from: string
  to: string
  subject: string
  files: boolean
  move: '' | 'archive' | 'trash' | `folder:${number}`
  category: Category | ''
  label: number
  read: boolean
  star: boolean
  quiet: boolean
}

export type RuleMail = {
  accountId: number
  from: Address
  to: Address[]
  subject: string
  files: boolean
}

export const blankRule = (patch: Partial<Rule> = {}): Rule => ({
  id: 0,
  accountId: 0,
  on: true,
  from: '',
  to: '',
  subject: '',
  files: false,
  move: '',
  category: '',
  label: 0,
  read: false,
  star: false,
  quiet: false,
  ...patch,
})

/** Commas mean “or”. */
export const wordsOf = (text: string) =>
  text
    .split(',')
    .map((one) => one.trim().toLowerCase())
    .filter(Boolean)

/** A whole address or a “@domain.com” has to fit exactly, so nobody can pretend. */
function isWho(word: string, { name, address }: Address) {
  const it = address.toLowerCase()
  if (ADDRESS.test(word)) return it === word
  if (word.startsWith('@')) return it.endsWith(word)
  return it.includes(word) || name.toLowerCase().includes(word)
}

export const hasCondition = (rule: Rule) =>
  rule.files || [rule.from, rule.to, rule.subject].some((one) => wordsOf(one).length > 0)

export const doesSomething = (rule: Rule) =>
  !!(rule.move || rule.category || rule.label || rule.read || rule.star || rule.quiet)

export function fitsRule(rule: Rule, mail: RuleMail) {
  if (!rule.on || !hasCondition(rule)) return false
  if (rule.accountId && rule.accountId !== mail.accountId) return false
  const any = (text: string, fits: (word: string) => boolean) => {
    const words = wordsOf(text)
    return !words.length || words.some(fits)
  }
  return (
    any(rule.from, (word) => isWho(word, mail.from)) &&
    any(rule.to, (word) => mail.to.some((one) => isWho(word, one))) &&
    any(rule.subject, (word) => mail.subject.toLowerCase().includes(word)) &&
    (!rule.files || mail.files)
  )
}
