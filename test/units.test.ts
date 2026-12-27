import assert from 'node:assert/strict'
import { test } from 'node:test'
import { eras } from '../src/shared/eras.ts'
import { claim } from '../src/shared/domain.ts'
import { classify, readStructure } from '../src/engine/parse.ts'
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
