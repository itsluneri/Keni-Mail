import type { Sorted } from '../shared/types.ts'
import { bridge } from './engine.ts'

export const TITLES: Record<Sorted, string> = {
  important: 'Important',
  news: 'News',
  notifications: 'Notifications',
  other: 'Other',
}

export const TWELVE_HOUR = bridge.twelveHour
const clock = new Intl.DateTimeFormat(TWELVE_HOUR ? 'en-US' : 'en-GB', {
  hour: TWELVE_HOUR ? 'numeric' : '2-digit',
  minute: '2-digit',
  hour12: TWELVE_HOUR,
})
const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(2024, month, 1)),
)
const DAYS = Array.from({ length: 7 }, (_, day) =>
  new Intl.DateTimeFormat('en', { weekday: 'short' }).format(new Date(2024, 0, 7 + day)),
)

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()

export const time = (at: number) => clock.format(at)

export const day = (at: number) => {
  const date = new Date(at)
  const year = date.getFullYear() === new Date().getFullYear() ? '' : ` ${date.getFullYear()}`
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${year}`
}

export function short(at: number) {
  const date = new Date(at)
  const now = new Date()
  if (sameDay(date, now)) return time(at)
  if (date.getFullYear() === now.getFullYear()) return day(at)
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

export const FIRST_DAY =
  (new Intl.Locale(navigator.language) as { getWeekInfo?(): { firstDay: number } }).getWeekInfo?.()
    .firstDay ?? 1

export const long = (at: number) => `${day(at)}, ${time(at)}`

export function when(at: number) {
  const date = new Date(at)
  const now = new Date()
  if (sameDay(date, now)) return `today at ${time(at)}`
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  if (sameDay(date, tomorrow)) return `tomorrow at ${time(at)}`
  if (at - now.getTime() < 6 * 86_400_000) return `${DAYS[date.getDay()]} at ${time(at)}`
  return `${day(at)} at ${time(at)}`
}

/** “4 days”, “2 hours”: how long ago something was. */
export function ago(at: number) {
  const hours = Math.max(1, Math.round((Date.now() - at) / 3_600_000))
  const days = Math.round(hours / 24)
  return hours < 24
    ? `${hours} ${hours === 1 ? 'hour' : 'hours'}`
    : `${days} ${days === 1 ? 'day' : 'days'}`
}

export function size(bytes: number) {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

export const count = (n: number) => (n > 9999 ? `${Math.floor(n / 1000)}k` : String(n))

export { nameOf } from '../shared/domain.ts'

export function choices(): { label: string; at: number }[] {
  const now = new Date()
  const at = (days: number, hour: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime()
  const monday = ((8 - now.getDay()) % 7) + (now.getDay() === 1 ? 7 : 0)
  return [
    { label: 'In an hour', at: now.getTime() + 3_600_000 },
    ...(now.getHours() < 17 ? [{ label: 'This evening', at: at(0, 18) }] : []),
    { label: 'Tomorrow', at: at(1, 8) },
    ...(monday > 1 ? [{ label: 'Next week', at: at(monday, 8) }] : []),
  ]
}
