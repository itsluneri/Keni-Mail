import { ADDRESS } from './people.ts'
import type { Address, Draft } from './types.ts'

const plain = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}
const people = (text: string): Address[] =>
  text
    .split(',')
    .map((one) => plain(one).trim())
    .filter((one) => ADDRESS.test(one))
    .map((address) => ({ name: '', address }))

/** What a link to an address says. Anything in it that isn’t text is left out, like files it would like to add. */
export function letterIn(url: string): Partial<Draft> | null {
  const [, to = '', query = ''] = /^mailto:([^?]*)\??(.*)$/is.exec(url) ?? []
  if (!/^mailto:/i.test(url)) return null
  const letter = {
    to: people(to),
    cc: [] as Address[],
    bcc: [] as Address[],
    subject: '',
    text: '',
  }
  for (const part of query.split('&')) {
    const at = part.indexOf('=')
    if (at < 0) continue
    const key = part.slice(0, at).toLowerCase()
    const value = part.slice(at + 1)
    if (key === 'to' || key === 'cc' || key === 'bcc') letter[key].push(...people(value))
    if (key === 'subject') letter.subject = plain(value).replace(/\s+/g, ' ')
    if (key === 'body') letter.text = plain(value).replace(/\r\n/g, '\n')
  }
  return letter
}
