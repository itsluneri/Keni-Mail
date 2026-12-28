import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dayIn, kindOf, matches, nudge, parcelOf, wants } from '../src/shared/sense.ts'

const SENT = new Date(2026, 11, 28, 10).getTime() // a Monday
const on = (month: number, day: number, year = 2026) => new Date(year, month - 1, day).getTime()

test('it knows which mails want an answer', () => {
  assert.equal(wants('Lunch', 'Are you free on Friday?'), 1)
  assert.equal(wants('Offer', 'Let me know what you think.'), 1)
  assert.equal(wants('Angebot', 'Kannst du mir die Datei schicken'), 1)
  assert.equal(wants('Contract', 'Could you sign this by tomorrow?'), 2)
  assert.equal(wants('Notes', 'Here are the notes from the call. Thanks!'), 0)
  assert.equal(wants('Link', 'It is here: https://example.com/?a=1&b=2'), 0)
  assert.equal(wants('Fine', 'Works for me.\n\nOn 3 Dec 2026, Ida wrote:\n> Does that work?'), 0)
  assert.equal(wants('Notes', 'Please note that we are closed.'), 0)
})

test('it reads the day in many spellings', () => {
  for (const [text, want] of [
    ['It should reach you tomorrow between 9 and 12.', on(12, 29)],
    ['Arriving in 5 days', on(1, 2, 2027)],
    ['Arriving Thursday', on(12, 31)],
    ['Expected on Monday', on(1, 4, 2027)],
    ['Delivery by 31 December', on(12, 31)],
    ['Delivery by Jan 3', on(1, 3, 2027)],
    ['Lieferung am 02.01.', on(1, 2, 2027)],
    ['Zustellung am 3. Januar 2027', on(1, 3, 2027)],
    ['Date: 2026-12-30', on(12, 30)],
    ['On 3 March 2024 we moved', 0],
    ['No date in here', 0],
  ] as const)
    assert.equal(new Date(dayIn(text, SENT)).toString(), new Date(want).toString(), text)
})

test('it follows a parcel from shipped to delivered', () => {
  assert.deepEqual(
    parcelOf(
      'Your order has shipped',
      'Order 302-1234567-7654321 is on its way.\nArriving Saturday',
      SENT,
    ),
    { key: '302-1234567-7654321', state: 'coming', day: on(1, 2, 2027) },
  )
  assert.deepEqual(
    parcelOf(
      'Delivery update',
      'Order 302-1234567-7654321 is delayed. It now arrives on 5 January.',
      SENT,
    ),
    { key: '302-1234567-7654321', state: 'late', day: on(1, 5, 2027) },
  )
  assert.deepEqual(
    parcelOf(
      'Delivered: your parcel',
      'Order 302-1234567-7654321 was delivered to your door.',
      SENT,
    ),
    { key: '302-1234567-7654321', state: 'there', day: 0 },
  )
  assert.deepEqual(
    parcelOf(
      'Dein Paket ist unterwegs',
      'Sendungsnummer: 00340434161094042557\nZustellung am 30.12.',
      SENT,
    ),
    { key: '00340434161094042557', state: 'coming', day: on(12, 30) },
  )
  assert.equal(
    parcelOf('Dein Paket wurde zugestellt', 'Sendungsnummer 00340434161094042557', SENT)?.state,
    'there',
  )
  assert.equal(
    parcelOf('Your parcel', 'Parcel 4117 will be delivered tomorrow.', SENT)?.state,
    'coming',
  )
  for (const text of [
    'Your parcel 302-5518274-1190327 could not be delivered.',
    'Parcel 302-5518274-1190327 has not yet been delivered.',
    'Delivered: 1 of 3 parcels. Order 302-5518274-1190327.',
    'Dein Paket 00340434161094042557 konnte nicht zugestellt werden.',
  ])
    assert.notEqual(parcelOf('Your parcel', text, SENT)?.state, 'there', text)
  assert.equal(parcelOf('Notes', 'The slides were delivered in room 4117.', SENT), null)
  assert.equal(parcelOf('On its way', 'Your parcel is on its way.', SENT), null)
})

test('it labels mail by what it is about', () => {
  const kind = (subject: string, text = '', machine = true) =>
    kindOf({ subject, text, from: 'shop@example.com', machine })
  assert.equal(kind('Parcel 4117 is on its way'), 'delivery')
  assert.equal(kind('Your invoice for December'), 'bill')
  assert.equal(kind('Rechnung Nr. 2291'), 'bill')
  assert.equal(kind('Your order #5521 is confirmed'), 'order')
  assert.equal(kind('Your sign-in code is 118 204'), 'sign-in')
  assert.equal(kind('Your flight to Lisbon is confirmed'), 'travel')
  assert.equal(kind('Winter sale starts now'), null)
  assert.equal(kind('Your order of the day', '', false), null)
  assert.equal(
    kindOf({ subject: 'Call', text: '', from: 'a@b.c', machine: false, files: ['invite.ics'] }),
    'meeting',
  )
})

test('own labels match whole words only', () => {
  const mail = {
    subject: 'Rent for May',
    text: 'The landlord wrote',
    from: 'x@home.example',
    machine: false,
  }
  assert.equal(matches('rent, landlord', mail), true)
  assert.equal(matches('ent', mail), false)
  assert.equal(matches('home.example', mail), true)
  assert.equal(matches('', mail), false)
})

test('a reminder keeps the greeting and the language', () => {
  assert.match(
    nudge('Hey Marek,\n\ndid you see the draft?', { name: 'Marek Dvorak', address: 'm@x.y' }),
    /^Hey Marek,\n\njust checking/,
  )
  assert.match(nudge('Did you see it?', { name: 'Ida Holm', address: 'i@x.y' }), /^Hi Ida,/)
  assert.match(
    nudge('Hallo Jana,\nich habe die Datei angehängt und warte noch auf dich.', undefined),
    /^Hallo Jana,\n\nich wollte .*Konntest du/,
  )
  assert.match(
    nudge(
      'Sehr geehrte Frau Lang,\nich habe Ihnen das Angebot geschickt und bitte um Antwort. Können Sie es prüfen?',
      undefined,
    ),
    /Konnten Sie/,
  )
})
