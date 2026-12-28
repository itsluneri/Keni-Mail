import type { Address } from './types.ts'
import { isSilent } from './domain.ts'
import { splitQuote } from './quote.ts'

/** What a mail wants, found with plain rules, so it works without any AI. */

const DAY = 86_400_000

const LINKS = /\bhttps?:\/\/\S+|\bwww\.\S+/gi
const SIGNED = /\n(?:-- ?\n|sent from my |von meinem \w+ gesendet)[\s\S]*$/i

export const spoken = (text: string) =>
  splitQuote(text).visible.replace(SIGNED, '').replace(LINKS, ' ').slice(0, 6000)

const REQUEST = new RegExp(
  [
    String.raw`\b(could|can|would|will) (you|we)\b`,
    String.raw`\b(let me|let us) know\b`,
    String.raw`\btell me\b`,
    String.raw`\b(please|pls) (?!do not|don['’]t|note|find|see|disregard|ignore)\w+`,
    String.raw`\bget back to me\b`,
    String.raw`\b(looking forward to|waiting for|await) (your|hearing)`,
    String.raw`\bwhat do you think\b`,
    String.raw`\b(kannst|könntest|würdest|magst|hast) du\b`,
    String.raw`\b(können|könnten|würden|haben) sie\b`,
    String.raw`\b(sag|sagt|gib|gebt|geben sie|sagen sie) (mir|uns)\b`,
    String.raw`\bmelde? dich\b|\bmelden sie sich\b`,
    String.raw`\bbitte (?!nicht|beachte|ignorier|entschuldig)\w+`,
    String.raw`\b(freue mich|warte) auf (deine|ihre)\b`,
  ].join('|'),
  'i',
)
const HURRY =
  /\b(urgent(ly)?|asap|as soon as possible|time.sensitive|deadline|by (today|tonight|tomorrow|eod|end of day)|before (noon|lunch|tonight)|today|dringend|eilig|sofort|so bald wie möglich|bis (heute|morgen)|heute noch|frist)\b/i

/** 0 means it wants nothing, 1 an answer, 2 an answer soon. */
export function wants(subject: string, text: string): 0 | 1 | 2 {
  const said = spoken(text)
  const asked = /[\p{L}\p{N})"”’'][ ]?\?(?=\s|$|["”’')])/u.test(`${said}\n${subject}`)
  if (!asked && !REQUEST.test(said)) return 0
  return HURRY.test(`${subject}\n${said}`) ? 2 : 1
}

/** The sentence that asks for something, short enough for one line. */
export function asked(text: string) {
  const parts = spoken(text)
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((one) => one.replace(/\s+/g, ' ').trim())
    .filter((one) => one.length > 5)
  const found = parts.find((one) => one.endsWith('?')) ?? parts.find((one) => REQUEST.test(one))
  if (!found) return ''
  return found.length > 140 ? `${found.slice(0, 139).trimEnd()}…` : found
}

export type Kind = 'delivery' | 'order' | 'bill' | 'travel' | 'meeting' | 'sign-in'

const KINDS: [Kind, RegExp][] = [
  [
    'sign-in',
    /\b(verification|security|login|log-in|sign-in|confirmation|one-time|access|2fa|bestätigungs|sicherheits|anmelde|einmal|zugangs)[ -]?code\b|\bverify your\b|\b(confirm|activate) your (e-?mail|account)\b|\breset your password|\bpassword (reset|changed)|\bnew (sign-?in|log-?in|device)\b|\bpasswort (zurücksetzen|geändert)|\bneue anmeldung\b/i,
  ],
  [
    'delivery',
    /\b(out for delivery|on (its|the) way|delivery (update|attempt|date|delayed)|(has|have|was|were|been|is) (shipped|dispatched|delivered)|shipp?ing (confirmation|update)|your (parcel|package|shipment|delivery)|track(ing)? (your|number)|parcel \S*\d)\b|\b(dein|ihr|deine|ihre) (paket|sendung|lieferung)\b|\b(versand|sendungs|zustell|liefer)(bestätigung|status|termin|update|ankündigung)|\b(zugestellt|versandt|versendet|unterwegs zu (dir|ihnen))\b/i,
  ],
  [
    'bill',
    /\b(invoice|receipt|bill|statement)\b.{0,24}(\d|for|from|ready|attached|available|due|paid)|\byour (invoice|receipt|bill|statement|payment)\b|\bpayment (received|failed|due|confirm|declined)|\brechnung\b|\brechnungs\w+|\b(quittung|kontoauszug|zahlungs(eingang|bestätigung|erinnerung)|mahnung)\b/i,
  ],
  [
    'travel',
    /\b(boarding pass|check-?in (is )?(open|now)|flight\b.{0,30}(\d|confirm|change|delay)|itinerary|e-?ticket|your (trip|flight|booking|reservation|stay)|booking (confirm|reference)|hotel (booking|reservation)|bordkarte|flug\b.{0,30}\d|buchungs(bestätigung|nummer)|deine reise|ihre reise|reservierungs?bestätigung|online-ticket)\b/i,
  ],
  [
    'order',
    /\border \S*\d|\border (#|no\b|number|confirm|received|update)|\b(your|deine|ihre) (order|bestellung)\b|\bthank(s| you) for your (order|purchase)|\bbestell(bestätigung|eingang|nummer|status)|\bauftragsbestätigung/i,
  ],
  [
    'meeting',
    /\b(invitation:|invited you to|meeting (invite|request|moved|at|on)|calendar (invite|event)|(call|meeting|review|interview) (is |moved |at |on |tomorrow|today|monday|tuesday|wednesday|thursday|friday)|einladung:|termin(einladung|erinnerung|bestätigung|vorschlag)|besprechung)\b/i,
  ],
]

export type Facts = {
  subject: string
  text: string
  from: string
  files?: string[]
  /** Written by a machine or sent to many people. */
  machine: boolean
}

export function kindOf({ subject, text, files = [], machine }: Facts): Kind | null {
  if (files.some((name) => /\.ics$/i.test(name))) return 'meeting'
  for (const [kind, test] of KINDS) {
    if (!machine && kind !== 'meeting' && kind !== 'bill') continue
    if (test.test(subject)) return kind
  }
  if (!machine) return null
  const start = text.slice(0, 700)
  const sure: Kind[] = ['sign-in', 'delivery', 'bill', 'travel']
  return KINDS.find(([kind, test]) => sure.includes(kind) && test.test(start))?.[0] ?? null
}

/** Labels of your own match their words, one after a comma each. */
export function matches(about: string, { subject, text, from }: Facts) {
  const hay = ` ${subject} ${from} ${text.slice(0, 4000)} `.toLowerCase()
  return about
    .toLowerCase()
    .split(/[,;\n]/)
    .map((one) => one.trim())
    .filter((one) => one.length > 2 && one.split(/\s+/).length < 5)
    .some((one) => {
      const at = hay.indexOf(one)
      return at > 0 && !/[\p{L}\p{N}]/u.test(hay[at - 1] ?? '')
    })
}

export type Parcel = {
  key: string
  state: 'coming' | 'late' | 'there'
  /** The day it should arrive at midnight, or 0. */
  day: number
}

const THERE =
  /\b(?<!(be|being|not|not been|nicht) )(delivered|zugestellt|geliefert)\b(?! (by|on|between|to you (on|by)|tomorrow|today between))/i
const NOT_YET =
  /\b(will|to|can|could|should|wird|werden|soll|kann)\b[^.\n]{0,60}(delivered|zugestellt|geliefert)/i
const MISSED =
  /(\b(not|never|unable|failed|cannot|nicht|kein\w*|konnten?|attempt\w*)\b|n[’']t\b)[^.\n]{0,60}\b(deliver(ed|y)?|zugestellt|geliefert|zustellung)\b/i
/** "2 of 3 parcels" means there is more to come. */
const partly = (text: string) => {
  const [, some, all] = /\b(\d{1,2}) (?:of|out of|von) (\d{1,2})\b/i.exec(text) ?? []
  return !!some && Number(some) < Number(all)
}
const LATE =
  /\b(delay(ed|s)?|running late|later than (planned|expected)|new (delivery|arrival) date|rescheduled|verspätet( sich)?|verzöger\w*|später als|neue[rs]? (liefer|zustell)(termin|datum))\b/i
const COMING =
  /\b(shipped|dispatched|on (its|the) way|out for delivery|in transit|arriv(es|ing)|will (arrive|be delivered|reach)|estimated delivery|expected (delivery|on|by)|versandt|versendet|verschickt|unterwegs|in zustellung|kommt (am|morgen|heute)|voraussichtlich\w*|lieferung (am|bis|morgen)|zustellung (am|bis|morgen))\b/i

const NUMBERS = [
  /\b(\d{3}-\d{7}-\d{7})\b/,
  /\b(1Z[0-9A-Z]{16})\b/,
  /\b(JJD\d{12,22}|00340\d{15})\b/,
  /\b(?:tracking|sendungs?|shipment|parcel|package|paket|order|bestell(?:ung|nummer)?|auftrag)s?(?:nummer|[- ](?:number|no\.?|nr\.?|id|code))?\s{0,3}[:#]?\s{0,3}#?((?=[A-Z0-9-]*\d{3})[A-Z0-9][A-Z0-9-]{3,34})\b/i,
]

const MONTHS = 'jan|feb|mar|mär|apr|may|mai|jun|jul|aug|sep|oct|okt|nov|dec|dez'.split('|')
const MONTH_AT = [0, 1, 2, 2, 3, 4, 4, 5, 6, 7, 8, 9, 9, 10, 11, 11]
const WEEK = [
  /^(sunday|sonntag)/i,
  /^(monday|montag)/i,
  /^(tuesday|dienstag)/i,
  /^(wednesday|mittwoch)/i,
  /^(thursday|donnerstag)/i,
  /^(friday|freitag)/i,
  /^(saturday|samstag|sonnabend)/i,
]
const NEAR =
  /(arriv|deliver|expect|reach|get(s)? (to you|here)|by|date|zustell|liefer|kommt|kommen|ankunft|ankomm|voraussichtlich|erwartet|eta\b)/i

const midnight = (at: number, plus = 0) => {
  const day = new Date(at)
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + plus).getTime()
}

/** Reads "tomorrow", "in 5 days", "Thursday", "31 Dec", "Dec 31", "31.12." and "2026-12-31". */
export function dayIn(text: string, sent: number): number {
  const from = new Date(sent)
  const today = midnight(sent)
  const fits = (at: number) => (at >= today && at - today <= 90 * DAY ? at : 0)
  const dated = (day: number, month: number, year = 0) => {
    if (day < 1 || day > 31 || month < 0 || month > 11) return 0
    const at = new Date(year || from.getFullYear(), month, day).getTime()
    return fits(at) || (year ? 0 : fits(new Date(from.getFullYear() + 1, month, day).getTime()))
  }
  const month = `(${MONTHS.join('|')})[a-zä]*`
  const finds: [RegExp, (found: RegExpExecArray) => number][] = [
    [/\b(20\d\d)-(\d\d)-(\d\d)\b/, (f) => dated(+f[3]!, +f[2]! - 1, +f[1]!)],
    [
      new RegExp(
        String.raw`\b(\d{1,2})(?:st|nd|rd|th|\.)? (?:of )?${month}\b(?:,? (20\d\d))?`,
        'i',
      ),
      (f) => dated(+f[1]!, MONTH_AT[MONTHS.indexOf(f[2]!.toLowerCase())] ?? -1, +(f[3] ?? 0)),
    ],
    [
      new RegExp(String.raw`\b${month}\.? (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (20\d\d))?`, 'i'),
      (f) => dated(+f[2]!, MONTH_AT[MONTHS.indexOf(f[1]!.toLowerCase())] ?? -1, +(f[3] ?? 0)),
    ],
    [/\b(\d{1,2})\.(\d{1,2})\.(20\d\d)?/, (f) => dated(+f[1]!, +f[2]! - 1, +(f[3] ?? 0))],
    [/\b(?:in|within) (\d{1,2}) (?:days?|tagen?)\b/i, (f) => fits(midnight(sent, +f[1]!))],
    [/\b(tomorrow|morgen)\b/i, () => midnight(sent, 1)],
    [/\b(today|tonight|heute)\b/i, () => today],
    [
      /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend)\b/i,
      (f) => {
        const day = WEEK.findIndex((one) => one.test(f[1]!))
        return midnight(sent, (day - from.getDay() + 7) % 7 || 7)
      },
    ],
  ]
  let best = { at: 0, index: Infinity }
  for (const [test, read] of finds) {
    const found = test.exec(text)
    const at = found && found.index < best.index ? read(found) : 0
    if (found && at) best = { at, index: found.index }
  }
  return best.at
}

export function parcelOf(subject: string, text: string, sent: number): Parcel | null {
  const said = text.replace(LINKS, ' ').slice(0, 5000)
  const all = `${subject}\n${said}`
  const start = `${subject}\n${said.slice(0, 900)}`
  const late = LATE.test(start)
  const there =
    !late &&
    THERE.test(start) &&
    !NOT_YET.test(start) &&
    !MISSED.test(start) &&
    !partly(start.slice(0, 400))
  if (!there && !late && !COMING.test(start)) return null
  const key = NUMBERS.map((one) => one.exec(all)?.[1]).find(Boolean)
  if (!key) return null
  const lines = all.split(/\n|(?<=[a-zäöüß)]{2}[.!?]) /).filter((line) => NEAR.test(line))
  const days = lines.map((line) => dayIn(line, sent)).filter(Boolean)
  const day = there ? 0 : late ? Math.max(0, ...days) : (days[0] ?? 0)
  return { key: key.toUpperCase(), state: there ? 'there' : late ? 'late' : 'coming', day }
}

const GREETING =
  /^\s*((?:hi|hey|hello|dear|hallo|liebe[rs]?|lieber|moin|servus|guten (?:tag|morgen)|sehr geehrte[rs]?)\b[^\n,!.]{0,60})[,!.]?\s*(?:\n|$)/i
const GERMAN = /\b(ich|und|nicht|dass|für|mit|eine?|wir|bitte|danke|grüße|viele|auch|noch|habe)\b/gi

/** A short reminder in the words the first mail used. */
export function nudge(text: string, to: Address | undefined) {
  const said = spoken(text)
  const german = (said.match(GERMAN) ?? []).length > 2
  const formal = german && /\b(Sie|Ihnen|Ihre[nmr]?)\b/.test(said)
  const first = (to?.name ?? '').split(/\s+/)[0] ?? ''
  const hello =
    GREETING.exec(said)?.[1]?.trim() ??
    (german ? (first ? `Hallo ${first}` : 'Hallo') : first ? `Hi ${first}` : 'Hi')
  if (!german)
    return `${hello},\n\njust checking in on this one. Did you get a chance to look at it?\n\nThanks!`
  return formal
    ? `${hello},\n\nich wollte kurz nachfragen: Konnten Sie sich das schon ansehen?\n\nVielen Dank!`
    : `${hello},\n\nich wollte kurz nachfragen: Konntest du dir das schon ansehen?\n\nDanke dir!`
}

/** Someone who could answer: not a machine, not yourself. */
export const answers = (to: Address[], me: string) =>
  to.find((one) => one.address && one.address !== me.toLowerCase() && !isSilent(one.address))
