import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tellAbout, tells } from '../src/shared/notify.ts'
import { plainNotes, tellUpdate } from '../src/shared/update.ts'
import { nameLists } from '../src/web/listNames.ts'
import { eras } from '../src/shared/eras.ts'
import { claim, isMadeUp } from '../src/shared/domain.ts'
import { people } from '../src/shared/draft.ts'
import { classify, readStructure } from '../src/engine/parse.ts'
import { isOneClick, isPlainLeave, postOneClick, readMailto, waysOut } from '../src/engine/leave.ts'
import {
  cleanDomain,
  closedTo,
  dnsHost,
  parseAutoconfig,
  presetForDomain,
  presetForMx,
} from '../src/engine/providers.ts'
import { decodeText, htmlToText, snippetOf, unflow } from '../src/engine/text.ts'
import { splitQuote } from '../src/shared/quote.ts'

test('providers are found by address', () => {
  assert.equal(presetForDomain('a@gmail.com')?.imap.host, 'imap.gmail.com')
  assert.equal(presetForDomain('a@hotmail.co.uk')?.auth, 'oauth')
  assert.equal(presetForDomain('a@web.de')?.smtp.security, 'starttls')
  assert.equal(presetForDomain('a@my-own-domain.dev'), null)
})

test('custom domains are found by their mail host', () => {
  const at = (host: string) => presetForMx(host, 'me@own.dev')
  assert.deepEqual(at('mx00.ionos.de')?.imap, { host: 'imap.ionos.de', port: 993, security: 'tls' })
  assert.equal(at('mx00.ionos.co.uk')?.smtp.host, 'smtp.ionos.co.uk')
  assert.equal(at('mx01.ionos.com')?.imap.host, 'imap.ionos.com')
  assert.equal(at('mx00.kundenserver.de')?.imap.host, 'imap.ionos.de')
  assert.equal(at('aspmx.l.google.com')?.provider, 'gmail')
  assert.equal(at('own-dev.mail.protection.outlook.com')?.provider, 'outlook')
  assert.equal(at('in1-smtp.messagingengine.com')?.provider, 'fastmail')
  assert.equal(at('mx.zoho.eu')?.imap.host, 'imappro.zoho.eu')
  assert.equal(at('mail.own.dev'), null)
})

test('autoconfig files are read, and plain text servers are skipped', () => {
  const found = parseAutoconfig(
    `<clientConfig><emailProvider><displayShortName>Host</displayShortName>
    <incomingServer type="imap"><hostname>plain.host</hostname><port>143</port><socketType>plain</socketType><username>%EMAILADDRESS%</username></incomingServer>
    <incomingServer type="imap"><hostname>imap.%EMAILDOMAIN%</hostname><port>993</port><socketType>SSL</socketType><username>%EMAILLOCALPART%</username></incomingServer>
    <outgoingServer type="smtp"><hostname>smtp.host</hostname><port>587</port><socketType>STARTTLS</socketType><username>x</username></outgoingServer></emailProvider></clientConfig>`,
    'me@own.dev',
  )
  assert.deepEqual(found?.imap, { host: 'imap.own.dev', port: 993, security: 'tls' })
  assert.equal(found?.username, 'me')
  assert.equal(found?.smtp.security, 'starttls')
})

test('mail text is decoded, unflowed and trimmed of quotes', () => {
  assert.equal(
    decodeText(Buffer.from('Gr=FC=DFe=\r\n!'), 'quoted-printable', 'iso-8859-1'),
    'Grüße!',
  )
  assert.equal(decodeText(Buffer.from('SGk='), 'base64', 'utf-8'), 'Hi')
  assert.equal(unflow('one \ntwo\nthree', false), 'one two\nthree')
  assert.equal(htmlToText('<style>p{}</style><p>A&amp;B</p><p>C<br>D</p>'), 'A&B\nC\nD')
  assert.equal(
    splitQuote('Yes.\n\nAm 1. Dez. 2026 um 10:00 schrieb Leni <a@b.de>:\n> Ok?').visible,
    'Yes.',
  )
  assert.equal(snippetOf('> only a quote'), '> only a quote')
})

test('mail is sorted by who wrote it and how', () => {
  const sort = (from: string, headers = {}, extra = {}) =>
    classify({
      from,
      to: ['me@own.dev'],
      me: 'me@own.dev',
      headers,
      known: false,
      replyToMe: false,
      ...extra,
    })
  assert.equal(sort('ana@example.com'), 'important')
  assert.equal(sort('ana@example.com', {}, { to: ['list@own.dev'] }), 'other')
  assert.equal(sort('news@shop.example', { 'list-unsubscribe': '<x>' }), 'news')
  assert.equal(sort('noreply@shop.example', { 'list-unsubscribe': '<x>' }), 'news')
  assert.equal(sort('billing@shop.example', { 'list-unsubscribe': '<x>' }), 'notifications')
  assert.equal(sort('no-reply@bank.example'), 'notifications')
  assert.equal(sort('news@shop.example', { 'list-id': 'x' }, { known: true }), 'important')
})

test('mail from shops is sorted by what it says', () => {
  const sort = (from: string, subject: string, headers = {}) =>
    classify({
      from,
      to: ['me@own.dev'],
      me: 'me@own.dev',
      subject,
      headers,
      known: false,
      replyToMe: false,
    })
  const list = { 'list-unsubscribe': '<https://shop.example/u>' }
  assert.equal(sort('hello@shop.example', 'Your order #4711 has shipped', list), 'notifications')
  assert.equal(sort('hallo@shop.example', 'Deine Bestellung ist da', list), 'notifications')
  assert.equal(sort('info@shop.example', 'Ihre Rechnung vom 3. Mai', list), 'notifications')
  assert.equal(sort('hello@app.example', '482913 is your login code', list), 'notifications')
  assert.equal(
    sort('hello@app.example', 'Your login code', { 'feedback-id': 'x' }),
    'notifications',
  )
  assert.equal(sort('hello@shop.example', 'New colors for spring', list), 'news')
  assert.equal(sort('hello@shop.example', 'Get 20% off your order', list), 'news')
  assert.equal(sort('service@paypal.com', '30 % Rabatt bei deinem nächsten Einkauf', list), 'news')
  assert.equal(sort('service@paypal.com', 'You sent a payment', list), 'notifications')
  assert.equal(sort('newsletter@shop.example', 'Hello again'), 'news')
  assert.equal(
    sort('notifications@github.com', '[shop] Add a 20% sale banner', { ...list, 'list-id': 'x' }),
    'notifications',
  )
  assert.equal(sort('ana@example.com', 'Your order of coffee'), 'important')
})

test('unsubscribe choices use sender addresses, adding the receiving account only for duplicates', () => {
  const accounts = new Map([
    [1, 'home@example.test'],
    [2, 'work@example.test'],
  ])
  const lists = nameLists(
    [
      { address: 'a@example.test', accountId: 1, messageId: 1 },
      { address: 'b@example.test', accountId: 1, messageId: 2 },
      { address: 'b@example.test', accountId: 2, messageId: 3 },
    ],
    accounts,
  )
  assert.deepEqual(
    lists.map((one) => one.label),
    [
      'a@example.test',
      'b@example.test to home@example.test',
      'b@example.test to work@example.test',
    ],
  )
})

test('ways to unsubscribe are read from the header', async () => {
  assert.deepEqual(
    waysOut('<mailto:out@list.example?subject=stop>, <https://list.example/u?id=1>'),
    {
      web: 'https://list.example/u?id=1',
      mail: 'mailto:out@list.example?subject=stop',
    },
  )
  assert.deepEqual(waysOut('<javascript:alert(1)>'), { web: '', mail: '' })
  assert.equal(isOneClick({ 'list-unsubscribe-post': 'List-Unsubscribe=One-Click' }), true)
  assert.equal(isOneClick({}), false)
  assert.deepEqual(readMailto('mailto:out@list.example?subject=Stop%20it&body=a%0D%0Ab'), {
    address: 'out@list.example',
    subject: 'Stop it',
    body: 'a b',
  })
  assert.equal(readMailto('mailto:a@b.example,c@d.example'), null)
  assert.equal(readMailto('mailto:'), null)
  for (const bad of ['http://list.example/u', 'https://127.0.0.1/u', 'https://localhost/u'])
    assert.equal(await postOneClick(bad), false, bad)
})

test('structures split into text, html, inline images and files', () => {
  const found = readStructure({
    type: 'multipart/mixed',
    childNodes: [
      {
        type: 'multipart/related',
        part: '1',
        childNodes: [
          { type: 'text/html', part: '1.1', encoding: 'base64', parameters: { charset: 'utf-8' } },
          {
            type: 'image/png',
            part: '1.2',
            id: '<logo>',
            disposition: 'inline',
            encoding: 'base64',
            size: 100,
          },
        ],
      },
      {
        type: 'application/pdf',
        part: '2',
        disposition: 'attachment',
        dispositionParameters: { filename: 'a.pdf' },
      },
    ],
  })
  assert.equal(found.html[0]?.part, '1.1')
  assert.deepEqual(
    found.files.map((one) => [one.name, one.inline, one.cid]),
    [
      ['attachment.png', true, 'logo'],
      ['a.pdf', false, ''],
    ],
  )
})

test('a link that shows one site and opens another is called out', () => {
  const says = (text: string, url: string) => claim(text, url).says
  assert.equal(says('https://www.paypal.com/signin', 'http://185.12.33.9/login'), 'www.paypal.com')
  assert.equal(says(' example.com ', 'https://example.com.evil.test/'), 'example.com')
  assert.equal(says('www.example.com', 'https://login.example.com/a'), '')
  assert.equal(says('https://example.com/a?b=c', 'https://example.com/a?b=c'), '')
  assert.equal(says('Read more', 'https://evil.test/'), '')
  assert.equal(says('Pay now.', 'https://evil.test/'), '')
  const start = performance.now()
  says('a-'.repeat(500_000), 'https://evil.test/')
  says('a.'.repeat(500_000), 'https://evil.test/')
  assert.ok(performance.now() - start < 200)
})

test('hidden letters and words around it don’t hide a wrong link', () => {
  const says = (text: string) => claim(text, 'https://evil.example/login').says
  assert.equal(says('pay\u200bpal.com'), 'paypal.com')
  assert.equal(says('Sign in at https://www.paypal.com/login'), 'www.paypal.com')
  assert.equal(says('paypal.com – sign in'), 'paypal.com')
  assert.equal(says('Invoice.pdf'), '')
  assert.equal(says('Open your account'), '')
  assert.equal(claim('www.shop.de/sale', 'https://news.shop.de/x').says, '')
})

test('unsubscribe mail only goes out unseen when it says nothing else', () => {
  const plain = (link: string) => isPlainLeave(readMailto(link)!, 'news@shop.example')
  assert.ok(plain('mailto:off@mail.shop.example'))
  assert.ok(plain('mailto:unsub-91@list.example?subject=unsubscribe%2091'))
  assert.ok(!plain('mailto:boss@work.example?subject=I%20quit&body=Today%20is%20my%20last%20day'))
  assert.ok(!plain('mailto:off@shop.example?body=I%20agree%20to%20pay%20500%20euros'))
})

test('typed addresses are read the way people write them', () => {
  const read = (text: string) => people(text).map((one) => [one.name, one.address])
  assert.deepEqual(read('Müller, Hans <hans@a.example>'), [['Müller, Hans', 'hans@a.example']])
  assert.deepEqual(read('"Doe, Jane" <jane@a.example>, bo@b.example'), [
    ['Doe, Jane', 'jane@a.example'],
    ['', 'bo@b.example'],
  ])
  assert.deepEqual(read('a@a.example; b@b.example c@c.example'), [
    ['', 'a@a.example'],
    ['', 'b@b.example'],
    ['', 'c@c.example'],
  ])
})

test('text next to HTML isn’t lost, and Japanese mail is readable', () => {
  const leaf = (type: string, part: string) => ({ type, part, size: 10, encoding: '7bit' })
  const shown = (node: object) =>
    readStructure(node as Parameters<typeof readStructure>[0]).html.map((one) => [
      one.part,
      !!one.plain,
    ])
  const both = {
    type: 'multipart/alternative',
    childNodes: [leaf('text/plain', '1.1'), leaf('text/html', '1.2')],
  }
  assert.deepEqual(
    shown({
      type: 'multipart/mixed',
      childNodes: [leaf('text/plain', '1'), leaf('text/html', '2')],
    }),
    [
      ['1', true],
      ['2', false],
    ],
  )
  assert.deepEqual(shown(both), [['1.2', false]])
  assert.deepEqual(
    shown({ type: 'multipart/mixed', childNodes: [both, leaf('text/plain', '2')] }),
    [
      ['1.2', false],
      ['2', true],
    ],
  )
  assert.deepEqual(shown({ type: 'multipart/mixed', childNodes: [leaf('text/plain', '1')] }), [])
  const japanese = Buffer.from('1b2442242224241b2842', 'hex')
  assert.equal(decodeText(japanese, '7bit', 'iso-2022-jp'), 'あい')
})

test('mail is grouped by day, week and month', () => {
  const at = (...parts: [number, number, number, number?]) => new Date(...parts).getTime()
  const sunday = eras(1, new Date(2026, 11, 27, 9))
  assert.equal(sunday(at(2026, 11, 27, 0)), 'Today')
  assert.equal(sunday(at(2026, 11, 28, 9)), 'Today')
  assert.equal(sunday(at(2026, 11, 26, 23)), 'Yesterday')
  assert.equal(sunday(at(2026, 11, 21, 0)), 'This week')
  assert.equal(sunday(at(2026, 11, 20, 23)), 'Last week')
  assert.equal(sunday(at(2026, 11, 13, 23)), 'December')
  assert.equal(sunday(at(2026, 10, 30)), 'November')
  assert.equal(sunday(at(2025, 11, 31)), 'December 2025')
  const monday = eras(1, new Date(2026, 11, 28, 9))
  assert.equal(monday(at(2026, 11, 27, 9)), 'Yesterday')
  assert.equal(monday(at(2026, 11, 26, 9)), 'Last week')
  const american = eras(7, new Date(2026, 11, 29, 9))
  assert.equal(american(at(2026, 11, 27, 9)), 'This week')
  assert.equal(american(at(2026, 11, 26, 9)), 'Last week')
  const newYear = eras(1, new Date(2027, 0, 1, 9))
  assert.equal(newYear(at(2026, 11, 31, 9)), 'Yesterday')
  assert.equal(newYear(at(2026, 11, 29, 9)), 'This week')
  assert.equal(newYear(at(2026, 11, 2, 9)), 'December 2026')
})

test('notifications can be picked for each category', () => {
  const every = ['important', 'news', 'notifications', 'other', 'own:3']
  const about = (now: Parameters<typeof tells>[0]) => every.filter((one) => tells(now, one))
  const usual = { notify: 'important', notifyFor: [] } as const
  const start = { ...usual, notifyFor: [] as string[] }
  assert.deepEqual(about(start), ['important', 'own:3'])
  const news = tellAbout(start, every, 'news', true)
  assert.equal(news.notify, 'some')
  assert.deepEqual(about(news), ['important', 'news', 'own:3'])
  assert.deepEqual(tellAbout(news, every, 'news', false), usual)
  const all = { notify: 'all', notifyFor: [] as string[] } as const
  const quieter = tellAbout(all, every, 'own:3', false)
  assert.deepEqual(about(quieter), ['important', 'news', 'notifications', 'other'])
  assert.deepEqual(tellAbout(quieter, every, 'own:3', true), all)
  const none = { notify: 'none', notifyFor: [] as string[] } as const
  const one = tellAbout(none, every, 'other', true)
  assert.deepEqual(about(one), ['other'])
  assert.deepEqual(tellAbout(one, every, 'other', false), none)
})

test('what is new in an update is shown as plain lines', () => {
  assert.equal(plainNotes('- One\n- **Two\n\n# Three'), 'One\nTwo\nThree')
  assert.equal(plainNotes('<ul><li>One</li><li>Two <b>big</b></li></ul>'), 'One\nTwo\nbig')
  assert.equal(plainNotes([{ note: 'One' }, { note: null }]), 'One')
  assert.equal(plainNotes(null), '')
  assert.equal(plainNotes('a\nb\nc\nd\ne\nf\ng').split('\n').length, 6)
})

test('a new version is told about on every system, and nothing else is', () => {
  assert.equal(tellUpdate({ state: 'ready', next: '0.2.0' })?.label, 'Restart')
  // A Mac can't install it by itself, so somebody has to be told that it is there.
  assert.deepEqual(tellUpdate({ state: 'manual', next: '0.2.0' }), {
    text: 'Keni Mail 0.2.0 is out',
    label: 'Download',
    next: '0.2.0',
  })
  for (const state of ['idle', 'checking', 'latest', 'loading', 'failed', 'off'] as const)
    assert.equal(tellUpdate({ state, next: '' }), undefined)
})

test('providers are found by address, and closed ones are explained', () => {
  const by = (email: string) => presetForDomain(email)?.imap.host
  assert.equal(by('me@posteo.net'), 'posteo.de')
  assert.equal(by('me@orange.fr'), 'imap.orange.fr')
  assert.equal(by('me@seznam.cz'), 'imap.seznam.cz')
  assert.equal(by('me@agentmail.to'), 'imap.agentmail.to')
  assert.equal(by('me@email.com'), 'imap.mail.com')
  assert.equal(by('me@notposteo.example'), undefined)
  assert.equal(presetForMx('mx1.spacemail.com', 'me@own.dev')?.imap.host, 'mail.spacemail.com')
  assert.equal(presetForMx('mx1.porkbun.com', 'me@own.dev')?.imap.host, 'imap.porkbun.com')
  assert.match(closedTo('route1.mx.cloudflare.net', 'own.dev'), /own\.dev.*forwards to/)
  assert.match(closedTo('tuta.com'), /Tuta/)
  assert.equal(closedTo('gmail.com'), '')
})

test('a domain is cleaned up, and its manager is recognized', () => {
  assert.equal(cleanDomain(' https://www.Own.dev/path?x=1 '), 'own.dev')
  assert.equal(cleanDomain('hello@own.co.uk'), 'own.co.uk')
  assert.equal(cleanDomain('müller.example'), 'xn--mller-kva.example')
  assert.equal(cleanDomain('no domain'), '')
  assert.equal(cleanDomain('localhost'), '')
  assert.equal(cleanDomain('a'.repeat(400) + '.dev'), '')
  assert.equal(dnsHost('adam.ns.cloudflare.com.').host, 'Cloudflare')
  assert.equal(dnsHost('ns-strato.ui-dns.biz').host, 'STRATO')
  assert.equal(dnsHost('ns-1and1.ui-dns.biz').host, 'IONOS')
  assert.equal(dnsHost('ns-1017.awsdns-63.net').host, 'AWS Route 53')
  assert.deepEqual(dnsHost('ns1.somewhere.example'), { host: 'somewhere.example', hostUrl: '' })
})

test('addresses made up for one mail are told from real ones', () => {
  for (const one of [
    '1axc4n2lngpriyjg3jilhqqjjrun6u8bl5nev9-leni=keni.app@bf54x.example.net',
    'bounce+5f2a1c.9d8e7f-leni=keni.app@mg.example.com',
    '0102018f3a7b2c4d5e6f7a8b9c0d1e2f@eu.example.com',
  ])
    assert.equal(isMadeUp(one), true, one)
  for (const one of [
    'maximilianmustermann1985@example.com',
    'nora.lind+news@example.com',
    'support@keni.app',
    'x1y2z3@example.com',
  ])
    assert.equal(isMadeUp(one), false, one)
})
