import type { Address } from './types.ts'

export type Answer = 'yes' | 'maybe' | 'no'

export type Guest = Address & { answer: Answer | '' }

/** One event from a calendar file. */
export type Invite = {
  uid: string
  version: number
  kind: 'invite' | 'cancelled' | 'answer' | 'event'
  title: string
  place: string
  /** Where a call happens, if it’s a call. */
  link: string
  start: number
  end: number
  /** Days don’t have a time, so `start` and `end` are midnight here, and `end` is the last day. */
  allDay: boolean
  repeats: string
  organizer: Address | null
  guests: Guest[]
  /** The one occurrence of a repeating event that this is about, or 0. */
  only: number
}

type Line = { name: string; params: Record<string, string>; value: string }
type Block = { name: string; lines: Line[]; blocks: Block[] }

const MOST = 400_000
const DAY = 86_400_000

function readLine(text: string): Line {
  let at = 0
  let quoted = false
  for (; at < text.length; at++) {
    if (text[at] === '"') quoted = !quoted
    else if (text[at] === ':' && !quoted) break
  }
  const [name = '', ...params] = text.slice(0, at).match(/(?:[^;"]|"[^"]*")+/g) ?? []
  return {
    name: name.toUpperCase(),
    params: Object.fromEntries(
      params.map((one) => {
        const is = one.indexOf('=')
        return [one.slice(0, is).toUpperCase(), one.slice(is + 1).replace(/^"|"$/g, '')]
      }),
    ),
    value: text.slice(at + 1),
  }
}

function readBlocks(text: string) {
  const root: Block = { name: '', lines: [], blocks: [] }
  const open = [root]
  for (const raw of text
    .slice(0, MOST)
    .replace(/\r?\n[ \t]/g, '')
    .split(/\r?\n/)) {
    if (!raw) continue
    const line = readLine(raw)
    const here = open.at(-1) ?? root
    if (line.name === 'BEGIN') {
      const block: Block = { name: line.value.trim().toUpperCase(), lines: [], blocks: [] }
      here.blocks.push(block)
      open.push(block)
    } else if (line.name === 'END') {
      if (open.length > 1) open.pop()
    } else here.lines.push(line)
  }
  return root
}

const find = (block: Block | undefined, name: string) =>
  block?.lines.find((one) => one.name === name)

const words = (line: Line | undefined) =>
  (line?.value ?? '')
    .replace(/\\n/gi, '\n')
    .replace(/\\([,;\\])/g, '$1')
    .trim()

const person = (line: Line | undefined): Address | null => {
  const address = line?.value
    .replace(/^mailto:/i, '')
    .trim()
    .toLowerCase()
  if (!line || !address?.includes('@')) return null
  const name = (line.params['CN'] ?? '').trim()
  return { name: name.toLowerCase() === address ? '' : name, address }
}

const ANSWERS: Record<string, Answer> = { ACCEPTED: 'yes', TENTATIVE: 'maybe', DECLINED: 'no' }

/** The time a clock shows, written as if it were UTC. */
function clock(value: string) {
  const it = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?)?/.exec(value.trim())
  if (!it) return NaN
  const [year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0] = it
    .slice(1)
    .map((one) => Number(one ?? 0))
  return Date.UTC(year, month - 1, day, hour, minute, second)
}

const here = (at: number) => {
  const it = new Date(at)
  return new Date(
    it.getUTCFullYear(),
    it.getUTCMonth(),
    it.getUTCDate(),
    it.getUTCHours(),
    it.getUTCMinutes(),
    it.getUTCSeconds(),
  ).getTime()
}

/** What a clock in a place shows at a moment, or null for places nobody knows. */
function inZone(zone: string, at: number) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    }).formatToParts(at)
    const of = (type: string) => Number(parts.find((one) => one.type === type)?.value ?? 0)
    return Date.UTC(of('year'), of('month') - 1, of('day'), of('hour'), of('minute'), of('second'))
  } catch {
    return null
  }
}

function fromZone(zone: string, shown: number) {
  const first = inZone(zone, shown)
  if (first === null) return null
  const guess = shown - (first - shown)
  const second = inZone(zone, guess) ?? shown
  return guess - (second - shown)
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

/** When a rule like “the last Sunday of March” starts in a year. */
function onset(block: Block, year: number) {
  const first = clock(find(block, 'DTSTART')?.value ?? '')
  if (Number.isNaN(first)) return NaN
  const rule = find(block, 'RRULE')?.value ?? ''
  const month = Number(/BYMONTH=(\d+)/.exec(rule)?.[1] ?? 0)
  const day = /BYDAY=([+-]?\d)?(\w\w)/.exec(rule)
  if (!month || !day) return first
  const time = ((first % DAY) + DAY) % DAY
  const nth = Number(day[1] ?? 1)
  const wanted = DAYS.indexOf(day[2] ?? 'SU')
  if (nth > 0) {
    const start = Date.UTC(year, month - 1, 1)
    const skip = (wanted - new Date(start).getUTCDay() + 7) % 7
    return start + (skip + (nth - 1) * 7) * 86_400_000 + time
  }
  const last = Date.UTC(year, month, 0)
  const back = (new Date(last).getUTCDay() - wanted + 7) % 7
  return last - (back + (-nth - 1) * 7) * 86_400_000 + time
}

/** Outlook uses its own names for places, but sends their rules along. */
function fromRules(zone: Block, shown: number) {
  const year = new Date(shown).getUTCFullYear()
  const all = zone.blocks
    .flatMap((block) =>
      [year - 1, year].map((one) => ({
        at: onset(block, one),
        to: find(block, 'TZOFFSETTO')?.value,
      })),
    )
    .filter((one) => !Number.isNaN(one.at))
    .sort((a, b) => a.at - b.at)
  const now = all.findLast((one) => one.at <= shown) ?? all[0]
  const it = /^([+-])(\d\d)(\d\d)/.exec(now?.to ?? '')
  if (!it) return null
  const minutes = Number(it[2]) * 60 + Number(it[3])
  return shown - (it[1] === '-' ? -minutes : minutes) * 60_000
}

function moment(line: Line | undefined, zones: Block[]) {
  if (!line) return NaN
  const shown = clock(line.value)
  if (Number.isNaN(shown) || /Z\s*$/.test(line.value)) return shown
  const name = line.params['TZID'] ?? ''
  if (!name) return here(shown)
  const known = fromZone(/[A-Z]\w+\/[\w+/-]+$/.exec(name)?.[0] ?? name, shown)
  if (known !== null) return known
  const zone = zones.find((one) => find(one, 'TZID')?.value === name)
  return (zone && fromRules(zone, shown)) ?? here(shown)
}

/** PT1H30M, P1D and the like. */
function lasts(value: string) {
  const it = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/.exec(value.trim())
  if (!it) return 0
  const [weeks = 0, days = 0, hours = 0, minutes = 0] = it.slice(1).map((one) => Number(one ?? 0))
  return (((weeks * 7 + days) * 24 + hours) * 60 + minutes) * 60_000
}

const EVERY: Record<string, [string, string]> = {
  DAILY: ['Every day', 'days'],
  WEEKLY: ['Every week', 'weeks'],
  MONTHLY: ['Every month', 'months'],
  YEARLY: ['Every year', 'years'],
}

function repeats(rule: string) {
  const every = EVERY[/FREQ=(\w+)/.exec(rule)?.[1] ?? '']
  if (!every) return ''
  const step = Number(/INTERVAL=(\d+)/.exec(rule)?.[1] ?? 1)
  return step > 1 ? `Every ${step} ${every[1]}` : every[0]
}

const CALLS =
  /https:\/\/(?:meet\.google\.com|[\w-]+\.zoom\.(?:us|com)|zoom\.us|teams\.(?:microsoft|live)\.com|[\w-]+\.webex\.com|whereby\.com|meet\.jit\.si|(?:www\.)?facetime\.apple\.com|facetime\.apple\.com)\/[^\s<>"\\]+/i

export function readInvite(text: string): Invite | null {
  const calendar = readBlocks(text).blocks.find((one) => one.name === 'VCALENDAR')
  const events = calendar?.blocks.filter((one) => one.name === 'VEVENT') ?? []
  const event = events.find((one) => !find(one, 'RECURRENCE-ID')) ?? events[0]
  if (!calendar || !event) return null
  const zones = calendar.blocks.filter((one) => one.name === 'VTIMEZONE')
  const from = find(event, 'DTSTART')
  const allDay = from?.params['VALUE'] === 'DATE' || /^\s*\d{8}\s*$/.test(from?.value ?? '')
  const start = allDay ? here(clock(from?.value ?? '')) : moment(from, zones)
  if (Number.isNaN(start)) return null
  const until = find(event, 'DTEND')
  const long = lasts(find(event, 'DURATION')?.value ?? '')
  let end = until
    ? allDay
      ? here(clock(until.value))
      : moment(until, zones)
    : start + (long || (allDay ? DAY : 0))
  if (Number.isNaN(end) || end < start) end = start
  // Calendars write the day after the last one.
  if (allDay && end > start) end = new Date(end - DAY / 2).setHours(0, 0, 0, 0)
  const method = (find(calendar, 'METHOD')?.value ?? '').trim().toUpperCase()
  const status = (find(event, 'STATUS')?.value ?? '').trim().toUpperCase()
  const place = words(find(event, 'LOCATION'))
  const about = words(find(event, 'DESCRIPTION'))
  const conference = words(find(event, 'X-GOOGLE-CONFERENCE'))
  const only = find(event, 'RECURRENCE-ID')
  return {
    uid: (find(event, 'UID')?.value ?? '').trim(),
    version: Number(find(event, 'SEQUENCE')?.value ?? 0) || 0,
    kind:
      method === 'CANCEL' || status === 'CANCELLED'
        ? 'cancelled'
        : method === 'REPLY'
          ? 'answer'
          : method === 'REQUEST'
            ? 'invite'
            : 'event',
    title: words(find(event, 'SUMMARY')) || 'Event',
    place: CALLS.test(place) ? '' : place,
    link: CALLS.exec(`${conference}\n${place}\n${about}`)?.[0] ?? '',
    start,
    end,
    allDay,
    repeats: repeats(find(event, 'RRULE')?.value ?? ''),
    organizer: person(find(event, 'ORGANIZER')),
    guests: event.lines
      .filter(
        (one) => one.name === 'ATTENDEE' && !/^(ROOM|RESOURCE)$/i.test(one.params['CUTYPE'] ?? ''),
      )
      .flatMap((one) => {
        const who = person(one)
        const answer: Guest['answer'] = ANSWERS[(one.params['PARTSTAT'] ?? '').toUpperCase()] ?? ''
        return who ? [{ ...who, answer }] : []
      })
      .slice(0, 200),
    only: only ? moment(only, zones) || 0 : 0,
  }
}

const two = (n: number) => String(n).padStart(2, '0')
const utc = (at: number) => new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
const date = (at: number) => {
  const it = new Date(at)
  return `${it.getFullYear()}${two(it.getMonth() + 1)}${two(it.getDate())}`
}
const text = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
/** Lines may only be 75 bytes long. 60 letters leave room for longer ones. */
const fold = (line: string) => [...line].join('').replace(/(.{60})(?=.)/gu, '$1\r\n ')

const STATUS: Record<Answer, string> = { yes: 'ACCEPTED', maybe: 'TENTATIVE', no: 'DECLINED' }

/** The file that tells the organizer’s calendar what you said. */
export function answerFile(invite: Invite, me: Address, answer: Answer, now = Date.now()) {
  const { organizer, start, end, allDay, only } = invite
  const at = (name: string, value: number) =>
    allDay ? `${name};VALUE=DATE:${date(value)}` : `${name}:${utc(value)}`
  const next = new Date(end)
  next.setDate(next.getDate() + 1)
  const name = me.name.replace(/["\r\n]/g, '')
  return [
    'BEGIN:VCALENDAR',
    'PRODID:-//Keni Mail//EN',
    'VERSION:2.0',
    'METHOD:REPLY',
    'BEGIN:VEVENT',
    `UID:${invite.uid}`,
    `SEQUENCE:${invite.version}`,
    `DTSTAMP:${utc(now)}`,
    ...(only ? [at('RECURRENCE-ID', only)] : []),
    at('DTSTART', start),
    at('DTEND', allDay ? next.getTime() : end),
    ...(organizer ? [`ORGANIZER:mailto:${organizer.address}`] : []),
    `ATTENDEE;PARTSTAT=${STATUS[answer]}${name ? `;CN="${name}"` : ''}:mailto:${me.address}`,
    `SUMMARY:${text(invite.title)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}

export const isCalendar = (file: { name: string; type: string }) =>
  /^(text\/calendar|application\/ics)\b/i.test(file.type) || /\.ics$/i.test(file.name)
