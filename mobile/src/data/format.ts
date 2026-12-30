const HOUR = 3_600_000
const DAY = 24 * HOUR

const twelve = (() => {
  try {
    return !!new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12
  } catch {
    return false
  }
})()

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const DAYS = 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')
const LONG_DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ')

const midnight = (at: number, plus = 0) => {
  const day = new Date(at)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + plus).getTime()
}

export function time(at: number) {
  const date = new Date(at)
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const hours = date.getHours()
  if (!twelve) return `${String(hours).padStart(2, '0')}:${minutes}`
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'AM' : 'PM'}`
}

export function day(at: number) {
  const date = new Date(at)
  const year = date.getFullYear() === new Date().getFullYear() ? '' : ` ${date.getFullYear()}`
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year}`
}

export const isToday = (at: number) => midnight(at) === midnight(Date.now())

/** As short as it gets, for a row. */
export const short = (at: number) => (isToday(at) ? time(at) : day(at).replace(/ \d{4}$/, ''))

export const long = (at: number) => (isToday(at) ? time(at) : `${day(at)}, ${time(at)}`)

/** “tomorrow at 08:00”, for the middle of a sentence. */
export function when(at: number) {
  const now = Date.now()
  if (midnight(at) === midnight(now)) return `today at ${time(at)}`
  if (midnight(at) === midnight(now, 1)) return `tomorrow at ${time(at)}`
  if (at > now && at - now < 6 * DAY) return `${LONG_DAYS[new Date(at).getDay()]} at ${time(at)}`
  return `${day(at)} at ${time(at)}`
}

export function ago(at: number) {
  const hours = Math.max(1, Math.round((Date.now() - at) / HOUR))
  const days = Math.round(hours / 24)
  return hours < 24
    ? `${hours} ${hours === 1 ? 'hour' : 'hours'}`
    : `${days} ${days === 1 ? 'day' : 'days'}`
}

/** The heading a mail stands under. */
export function era(at: number) {
  const now = Date.now()
  if (at >= midnight(now)) return 'Today'
  if (at >= midnight(now, -1)) return 'Yesterday'
  if (at >= midnight(now, -6)) return 'This week'
  return 'Earlier'
}

export function size(bytes: number) {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

/** The moments a mail can come back at. */
export function moments() {
  const now = new Date()
  const at = (days: number, hour: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime()
  const monday = ((8 - now.getDay()) % 7) + (now.getDay() === 1 ? 7 : 0)
  const named = (moment: number) => `${DAYS[new Date(moment).getDay()]}, ${time(moment)}`
  const hour = now.getTime() + HOUR
  return [
    { label: 'In an hour', at: hour, says: time(hour), icon: 'clock' as const },
    ...(now.getHours() < 17
      ? [
          {
            label: 'This evening',
            at: at(0, 18),
            says: time(at(0, 18)),
            icon: 'evening' as const,
          },
        ]
      : []),
    { label: 'Tomorrow', at: at(1, 8), says: named(at(1, 8)), icon: 'sun' as const },
    ...(monday > 1
      ? [
          {
            label: 'Next week',
            at: at(monday, 8),
            says: named(at(monday, 8)),
            icon: 'week' as const,
          },
        ]
      : []),
  ]
}
