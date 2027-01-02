import type { Verdict } from './types.ts'

/**
 * What is wrong in a few words, taken from the first reason of the spam check. The same as on the computer
 * (verdictTitle in design/letter.tsx).
 */
export function titleOf(verdict: Verdict, [first = '']: string[], junk: boolean) {
  const twin = /^You know (.+) as /.exec(first)?.[1]
  if (twin) return `This isn’t the ${twin} you know`
  const copied = / looks like (.+), but/.exec(first)?.[1]
  // Mail that was judged before has it in small letters.
  if (copied)
    return `This isn’t ${/[A-Z]/.test(copied) ? copied : copied[0]!.toUpperCase() + copied.slice(1)}`
  const posed = /^It warns you in the name of (.+), but /.exec(first)?.[1]
  if (posed) return `This isn’t ${posed}`
  if (first.includes('can run on your computer')) return 'The file in this mail is a program'
  const signed = /^It’s signed “(.+?)”/.exec(first)?.[1]
  if (signed) return `This doesn’t come from ${signed}`
  if (first.includes('couldn’t be confirmed')) return 'Nobody can say who sent this'
  if (first.includes('links don’t go')) return 'The links in this mail lie'
  if (verdict === 'danger') return 'Be careful with this mail'
  return junk ? 'This is in Spam' : 'This looks like spam'
}
