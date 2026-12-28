import assert from 'node:assert/strict'
import { test } from 'node:test'
import { answerFile, readInvite } from '../src/shared/invite.ts'

const file = (...lines: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR', ''].join('\r\n')
const at = (iso: string) => new Date(iso).getTime()

const GOOGLE = file(
  'METHOD:REQUEST',
  'BEGIN:VEVENT',
  'DTSTART:20270114T140000Z',
  'DTEND:20270114T143000Z',
  'ORGANIZER;CN=Ida Holm:mailto:Ida@example.com',
  'UID:abc@google.com',
  'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=me@own',
  ' .dev;X-NUM-GUESTS=0:mailto:me@own.dev',
  'ATTENDEE;CUTYPE=INDIVIDUAL;PARTSTAT=ACCEPTED;CN="Holm, Ida":mailto:ida@example.com',
  'ATTENDEE;CUTYPE=ROOM;PARTSTAT=ACCEPTED;CN=Big room:mailto:room@example.com',
  'X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij',
  'DESCRIPTION:Bring tea\\, please.\\nSee you',
  'SEQUENCE:2',
  'SUMMARY:Layouts\\, second look',
  'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TH',
  'END:VEVENT',
)

test('an invitation is read', () => {
  const it = readInvite(GOOGLE)
  assert.equal(it?.kind, 'invite')
  assert.equal(it.title, 'Layouts, second look')
  assert.equal(it.start, at('2027-01-14T14:00:00Z'))
  assert.equal(it.end, at('2027-01-14T14:30:00Z'))
  assert.deepEqual(it.organizer, { name: 'Ida Holm', address: 'ida@example.com' })
  assert.deepEqual(it.guests, [
    { name: '', address: 'me@own.dev', answer: '' },
    { name: 'Holm, Ida', address: 'ida@example.com', answer: 'yes' },
  ])
  assert.equal(it.link, 'https://meet.google.com/abc-defg-hij')
  assert.equal(it.repeats, 'Every 2 weeks')
  assert.equal(it.version, 2)
})

test('places on the map and Outlook’s own names both get the right time', () => {
  const event = (zone: string, day: string) => [
    'BEGIN:VEVENT',
    `DTSTART;TZID="${zone}":${day}T090000`,
    'DURATION:PT1H30M',
    'UID:1',
    'END:VEVENT',
  ]
  const summer = readInvite(file(...event('Europe/Berlin', '20270701')))
  assert.equal(summer?.start, at('2027-07-01T07:00:00Z'))
  assert.equal(summer.end, at('2027-07-01T08:30:00Z'))
  const winter = readInvite(file(...event('America/New_York', '20270114')))
  assert.equal(winter?.start, at('2027-01-14T14:00:00Z'))
  const rules = [
    'BEGIN:VTIMEZONE',
    'TZID:Somewhere Standard Time',
    'BEGIN:STANDARD',
    'DTSTART:16010101T030000',
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10',
    'END:STANDARD',
    'BEGIN:DAYLIGHT',
    'DTSTART:16010101T020000',
    'TZOFFSETFROM:+0100',
    'TZOFFSETTO:+0200',
    'RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3',
    'END:DAYLIGHT',
    'END:VTIMEZONE',
  ]
  const own = (day: string) =>
    readInvite(file(...rules, ...event('Somewhere Standard Time', day)))?.start
  assert.equal(own('20270701'), at('2027-07-01T07:00:00Z'))
  assert.equal(own('20270114'), at('2027-01-14T08:00:00Z'))
  // Summer time starts on 28 March and ends on 31 October in 2027.
  assert.equal(own('20270327'), at('2027-03-27T08:00:00Z'))
  assert.equal(own('20270328'), at('2027-03-28T07:00:00Z'))
  assert.equal(own('20271031'), at('2027-10-31T08:00:00Z'))
})

test('whole days, cancelled events and answers', () => {
  const days = readInvite(
    file(
      'METHOD:CANCEL',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20270301',
      'DTEND;VALUE=DATE:20270304',
      'UID:2',
      'END:VEVENT',
    ),
  )
  assert.equal(days?.kind, 'cancelled')
  assert.equal(days.allDay, true)
  assert.equal(days.start, new Date(2027, 2, 1).getTime())
  assert.equal(days.end, new Date(2027, 2, 3).getTime())
  assert.equal(readInvite('nothing here'), null)
  assert.equal(readInvite(file('BEGIN:VEVENT', 'UID:3', 'END:VEVENT')), null)
})

test('an answer can be read by the other side', () => {
  const invite = readInvite(GOOGLE)
  assert.ok(invite)
  const text = answerFile(invite, { name: 'Leni', address: 'me@own.dev' }, 'maybe')
  assert.ok(text.split('\r\n').every((line) => Buffer.byteLength(line) <= 75))
  const back = readInvite(text)
  assert.equal(back?.kind, 'answer')
  assert.equal(back.uid, invite.uid)
  assert.equal(back.version, 2)
  assert.equal(back.start, invite.start)
  assert.equal(back.title, invite.title)
  assert.deepEqual(back.guests, [{ name: 'Leni', address: 'me@own.dev', answer: 'maybe' }])
  // Nobody can smuggle a line of their own into the file.
  const bad = answerFile(
    { ...invite, title: 'Tea\r\nATTENDEE:mailto:x@y.z' },
    { name: 'A"\r\nB', address: 'me@own.dev' },
    'yes',
  )
  assert.equal(readInvite(bad)?.guests.length, 1)
})

test('one day of a repeating event stays that day', () => {
  const one = readInvite(
    file(
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      'RECURRENCE-ID;VALUE=DATE:20270305',
      'DTSTART;VALUE=DATE:20270306',
      'ORGANIZER:mailto:a@b.dev',
      'UID:4',
      'END:VEVENT',
    ),
  )
  assert.ok(one?.only)
  assert.match(
    answerFile(one, { name: '', address: 'c@d.dev' }, 'no'),
    /RECURRENCE-ID;VALUE=DATE:20270305/,
  )
})
