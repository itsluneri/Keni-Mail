/** What someone typed into the search field, taken apart. */
export type Query = {
  words: string[]
  from: string[]
  to: string[]
  subject: string[]
  names: string[]
  files: boolean
  unread: boolean
  starred: boolean
  after: number
  before: number
  larger: number
  smaller: number
}

const SIZES: Record<string, number> = { '': 1, b: 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3 }

/** `5mb`, `300k` or just a number of bytes. */
function bytes(text: string) {
  const [, number = '', unit = ''] = /^(\d+(?:[.,]\d+)?)\s*([bkmg]?)b?$/i.exec(text) ?? []
  return number
    ? Math.round(Number(number.replace(',', '.')) * (SIZES[unit.toLowerCase()] ?? 1))
    : 0
}

/** The start of a day, month or year. `7d`, `2w`, `3m` and `1y` count back from today. */
export function dayOf(text: string, now = Date.now()) {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const word = text.toLowerCase()
  if (word === 'today') return today.getTime()
  if (word === 'yesterday') return today.setDate(today.getDate() - 1)
  const [, count = '', unit = ''] = /^(\d{1,3})([dwmy])$/.exec(word) ?? []
  if (count) {
    const back = Number(count)
    if (unit === 'd') today.setDate(today.getDate() - back)
    if (unit === 'w') today.setDate(today.getDate() - back * 7)
    if (unit === 'm') today.setMonth(today.getMonth() - back)
    if (unit === 'y') today.setFullYear(today.getFullYear() - back)
    return today.getTime()
  }
  const first = /^(\d{4})(?:[-/.](\d{1,2})(?:[-/.](\d{1,2}))?)?$/.exec(word)
  const last = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(word)
  const [year, month, day] = first
    ? [first[1], first[2] ?? 1, first[3] ?? 1].map(Number)
    : last
      ? [last[3], last[2], last[1]].map(Number)
      : []
  if (!year || !month || !day || month > 12 || day > 31) return 0
  return new Date(year, month - 1, day).getTime()
}

export function readQuery(text: string, now = Date.now()): Query {
  const out: Query = {
    words: [],
    from: [],
    to: [],
    subject: [],
    names: [],
    files: false,
    unread: false,
    starred: false,
    after: 0,
    before: 0,
    larger: 0,
    smaller: 0,
  }
  for (const token of text.match(/\w+:"[^"]*"|\w+:\S+|"[^"]*"|\S+/g) ?? []) {
    const [, name = '', raw = ''] = /^(\w+):(.*)$/.exec(token) ?? []
    const key = name.toLowerCase()
    const value = raw.replace(/"/g, '').trim()
    if (value) {
      if (key === 'from' || key === 'to' || key === 'subject') {
        out[key].push(value)
        continue
      }
      if (key === 'filename' || key === 'file') {
        out.names.push(value)
        continue
      }
      if (key === 'has' && value.startsWith('att')) {
        out.files = true
        continue
      }
      if (key === 'is' && (value === 'unread' || value === 'starred')) {
        out[value] = true
        continue
      }
      if (key === 'after' || key === 'before') {
        const at = dayOf(value, now)
        // Half a date is still being typed, so it doesn’t search for the word.
        if (at) out[key] = at
        continue
      }
      if (key === 'larger' || key === 'smaller') {
        out[key] = bytes(value)
        continue
      }
    }
    const word = token.replace(/"/g, '').trim()
    if (/[\p{L}\p{N}]/u.test(word)) out.words.push(word)
  }
  return out
}
