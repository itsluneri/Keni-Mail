import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preview } from '../src/engine/text.ts'
import { imageType, iconsIn } from '../src/engine/logos.ts'
import {
  imitates,
  judge,
  likeness,
  linksOf,
  readHead,
  tokensOf,
  verified,
  type Case,
  type Count,
  type Head,
} from '../src/engine/spam.ts'
import { isSilent, siteOf } from '../src/shared/domain.ts'
import { contactIn, forwardNote, replyNote } from '../src/shared/notes.ts'
import type { Message } from '../src/shared/types.ts'

const head = (patch: Partial<Head> = {}): Head => ({
  spf: 'pass',
  dkim: 'pass',
  dmarc: 'pass',
  signed: [],
  flagged: 0,
  bulk: false,
  auto: false,
  sensitive: '',
  ...patch,
})
const none = head({ spf: '', dkim: '', dmarc: '' })
const failed = head({ spf: 'fail', dkim: 'none', dmarc: 'fail' })

const mail = (from: string, name: string, patch: Partial<Case> = {}): Case => ({
  me: 'leni@keni.test',
  myName: 'Leni Sommer',
  from: { name, address: from },
  replyTo: [],
  subject: 'Hello',
  text: 'Hello Leni, see you on Friday.',
  html: '',
  files: [],
  head: head(),
  known: false,
  answersMe: false,
  received: 0,
  trust: 0,
  twin: '',
  learned: null,
  ...patch,
})
const verdict = (it: Case) => judge(it).verdict

test('ordinary mail is left alone', () => {
  const fine: [string, Case][] = [
    ['a stranger', mail('ana@example.com', 'Ana Ruiz')],
    ['a server that checks nothing', mail('ana@example.com', 'Ana Ruiz', { head: none })],
    [
      'a real shipping notice',
      mail('noreply@dhl.de', 'DHL Paket', {
        subject: 'Ihre Sendung kommt heute',
        text: 'Ihr Paket kommt heute zwischen 12 und 14 Uhr.',
        head: head({ auto: true }),
      }),
    ],
    [
      'a real password reset',
      mail('account-security-noreply@accountprotection.microsoft.com', 'Microsoft account team', {
        subject: 'Verify your account',
        text: 'Please confirm your identity within 24 hours. Your password expires soon.',
      }),
    ],
    [
      'a newsletter that tracks its links',
      mail('news@shop.example', 'Shop', {
        subject: 'LAST DAY: EVERYTHING HALF PRICE!!',
        html: '<a href="https://click.mailer.example/x">www.shop.example</a>',
        text: 'Claim your gift before midnight.',
        head: head({ bulk: true }),
      }),
    ],
    [
      'a mailing list that breaks the signature',
      mail('ana@example.com', 'Ana Ruiz', { head: { ...failed, bulk: true } }),
    ],
    [
      'a friend with an odd subject',
      mail('jo@example.com', 'Jo', { subject: 'CALL ME BACK PLEASE!!', known: true }),
    ],
    [
      'a friend sending a program',
      mail('jo@example.com', 'Jo', { files: [{ name: 'notes.pdf' }] }),
    ],
    [
      'a friend with a second address',
      mail('jo.falk@example.org', 'Jo Falk', { twin: 'jo@example.com' }),
    ],
    [
      'the same friend, and a server that checks nothing',
      mail('jo.falk@example.org', 'Jo Falk', { twin: 'jo@example.com', head: none }),
    ],
    [
      'an answer to me from an unknown address',
      mail('desk@bank.example', 'Desk', {
        answersMe: true,
        text: 'Please verify your account details.',
      }),
    ],
    [
      'a person who writes about bitcoin',
      mail('tim@example.com', 'Tim', { text: 'Did you read the piece on bitcoin and wallets?' }),
    ],
    [
      'a sender I allowed',
      mail('win@prize.example', 'You have won', { trust: 1, subject: 'You have won!!' }),
    ],
  ]
  for (const [name, it] of fine)
    assert.equal(verdict(it), 'ok', `${name}: ${JSON.stringify(judge(it))}`)
})

test('spam and scams are caught', () => {
  const bad: [string, string[], Case][] = [
    [
      'a look-alike domain',
      ['spam'],
      mail('service@paypa1.com', 'PayPal', {
        subject: 'Your account is limited',
        text: 'Your account has been limited. Confirm your identity within 24 hours.',
        html: '<a href="https://paypa1.com/login">Log in</a>',
      }),
    ],
    [
      'a forged sender',
      ['spam', 'danger'],
      mail('service@paypal.com', 'PayPal', {
        head: failed,
        text: 'Your account is suspended. Verify your billing details.',
        html: '<a href="http://185.12.33.9/login">https://www.paypal.com</a>',
      }),
    ],
    [
      'blackmail from my own address',
      ['spam'],
      mail('leni@keni.test', 'Leni', {
        head: failed,
        subject: 'I recorded you',
        text: 'I have hacked your device and recorded you. Send bitcoin to this wallet address.',
      }),
    ],
    [
      'an inheritance',
      ['spam'],
      mail('barrister_cole@gmail.com', 'Barrister Cole', {
        subject: 'NEXT OF KIN',
        text: 'You are the beneficiary of 4.5 million dollars. We need to transfer the fund to you.',
        head: none,
      }),
    ],
    [
      'a delivery fee from a private address',
      ['spam', 'danger'],
      mail('dhl_service882@gmail.com', 'DHL Paket', {
        text: 'Ihr Paket wartet. Bitte zahlen Sie die Zollgebühr.',
      }),
    ],
    [
      'a program as an attachment',
      ['danger', 'spam'],
      mail('billing@acme.example', 'Acme', { files: [{ name: 'invoice.pdf.exe' }], head: none }),
    ],
    [
      'a fake sign-in page as an attachment',
      ['danger', 'spam'],
      mail('scan@acme.example', 'Scanner', {
        files: [{ name: 'Voicemail.html' }],
        head: none,
        subject: 'Your password expires',
        text: 'Your password expires today.',
      }),
    ],
    [
      'a colleague’s name on a strange address',
      ['danger', 'spam'],
      mail('office_mail77@gmail.com', 'Marek Dvorak', {
        twin: 'marek@example.com',
        text: 'I need gift cards for a client. Please buy five and send the codes.',
        head: head(),
      }),
    ],
    [
      'what the provider already flagged',
      ['maybe', 'spam'],
      mail('x@y.example', 'Deals', { head: head({ flagged: 1, dmarc: '', dkim: '' }) }),
    ],
    ['a sender I marked', ['spam'], mail('ana@example.com', 'Ana', { trust: -1 })],
    [
      'letters from two alphabets',
      ['danger', 'maybe', 'spam'],
      mail('info@service.example', 'Аmazon Prime', {
        head: none,
        text: 'Your card will expire. Update it to keep your account from being suspended.',
      }),
    ],
  ]
  for (const [name, wanted, it] of bad)
    assert.ok(wanted.includes(verdict(it)), `${name}: ${JSON.stringify(judge(it))}`)
  for (const [name, , it] of bad) assert.ok(judge(it).why.length, `${name} has a reason`)
})

test('fake warnings about your posts and accounts are caught', () => {
  // All of these pass every check: whoever makes them owns the address they come from.
  const post =
    'Hi Leni Sommer\n\nWe have reviewed your latest post in detail and determined that it does not align with our standards.\n\nIf you need to provide an explanation, you can review the case details.\n\nDelivered to X account.'
  const list = head({ bulk: true })
  const button = (to: string) => `<a href="${to}">Examine</a>`
  const fakes: [string, Case][] = [
    [
      'X and a DMCA number',
      mail('notify@mail.policyviolation-x.com', 'X', {
        subject: 'DMCA#335583520: Latest post',
        text: post,
        html: button('https://policyviolation-x.com/case'),
      }),
    ],
    [
      'the same as a newsletter',
      mail('notify@mail.policyviolation-x.com', 'X', { text: post, head: list }),
    ],
    [
      'the same from an address that says nothing',
      mail('no-reply@brightlane.example', 'X', {
        subject: 'DMCA#335583520: Latest post',
        text: post,
      }),
    ],
    [
      'the same as a newsletter from there',
      mail('no-reply@brightlane.example', 'X', { text: post, head: list }),
    ],
    ['an X from another alphabet', mail('a@brightlane.example', 'Х', { text: post })],
    ['an X from another font', mail('a@brightlane.example', '𝐗', { text: post })],
    [
      'only the end says who it is',
      mail('case@rights-desk.example', 'Copyright Team', {
        text: 'Your video has been reported for copyright infringement. Submit an appeal within 24 hours or your channel will be removed.\n\n© 2026 YouTube',
        head: none,
      }),
    ],
    [
      'Instagram, with letters nobody sees between the others',
      mail('help@igcase.example', 'Instagram Support', {
        text: 'Your acc\u200bount viol\u200bates our comm\u200bunity guide\u200blines. File an appeal.',
      }),
    ],
    [
      'Meta, and a page anybody can make',
      mail('noreply@pages-review.example', 'Meta Business Support', {
        text: 'Your page violates our advertising policies and will be restricted. Request a review.',
        html: button('https://meta-case-10293.vercel.app/'),
      }),
    ],
    [
      'an office that isn’t one',
      mail('notice@copyright-appeal-center.net', 'Copyright Center', {
        subject: 'Copyright notice #882199',
        text: 'Your content infringes the copyright of a third party. Submit a counter notice.',
      }),
    ],
    [
      'TikTok in German',
      mail('hinweis@kontohilfe.example', 'TikTok', {
        text: 'Dein Video verstößt gegen unsere Gemeinschaftsstandards. Lege Einspruch ein, sonst wird dein Konto gesperrt.',
      }),
    ],
    [
      'Facebook in Spanish',
      mail('aviso@revision.example', 'Facebook', {
        text: 'Tu página infringe los derechos de autor. Puedes presentar un recurso.',
      }),
    ],
    [
      'Instagram in French',
      mail('avis@revision.example', 'Instagram', {
        text: 'Votre compte enfreint nos règles. Vous pouvez faire appel.',
      }),
    ],
    [
      'a locked Discord account',
      mail('safety@trust-check.example', 'Discord', {
        text: 'Your account has been limited. Verify your identity within 24 hours.',
      }),
    ],
    [
      'the name of the brand in the address',
      mail('team@instagramhelpcenter.com', 'Help Center', { text: 'Please read our message.' }),
    ],
  ]
  for (const [name, it] of fakes) {
    const found = judge(it)
    assert.ok(['danger', 'spam'].includes(found.verdict), `${name}: ${JSON.stringify(found)}`)
    assert.ok(found.why.length, `${name} has a reason`)
  }
  assert.equal(verdict(fakes[0]![1]), 'spam', 'the one that was reported')
})

test('real warnings and mail about them are left alone', () => {
  const post = 'Your post violates our rules and was removed. You can submit an appeal.'
  const fine: [string, Case][] = [
    ['X itself', mail('notify@x.com', 'X', { text: post, subject: 'Case #33558352' })],
    ['X from its old address', mail('verify@twitter.com', 'X', { text: post })],
    ['Instagram itself', mail('security@mail.instagram.com', 'Instagram', { text: post })],
    ['Instagram from Facebook', mail('security@facebookmail.com', 'Instagram', { text: post })],
    [
      'YouTube itself',
      mail('no-reply@youtube.com', 'YouTube', {
        subject: 'Your video has a copyright claim',
        text: 'A copyright claim was made on your video. You can dispute it.',
      }),
    ],
    [
      'a small forum that removed a post',
      mail('mod@forum.example', 'Ferry Forum', {
        text: `${post} Your account is limited for a day.`,
      }),
    ],
    [
      'a host that passes a notice on',
      mail('abuse@host.example', 'Host Abuse Team', {
        subject: 'DMCA notice #88213 for your website',
        text: 'We received a complaint that your website infringes a copyright. Please send us a statement within 48 hours.',
      }),
    ],
    [
      'a newsletter about such things',
      mail('hello@creators.example', 'Instagram Tips Weekly', {
        head: head({ bulk: true }),
        text: 'What to do when your post violates the community guidelines: how to appeal, step by step.',
      }),
    ],
    [
      'a lawyer',
      mail('office@lawfirm.example', 'Falk & Partner', {
        text: 'Attached is our answer about the copyright of your photos. Call me before you file the appeal.',
      }),
    ],
    [
      'a friend who lost an account',
      mail('tim@example.com', 'Tim', {
        text: 'Instagram says my account violates their guidelines, did your account get locked as well?',
      }),
    ],
    [
      'somebody who makes videos',
      mail('tim.films@gmail.com', 'Tim Films YouTube', { text: 'Want to make a video with me?' }),
    ],
    ['two brands together', mail('news@shoes.example', 'Nike x Adidas', { text: 'New shoes.' })],
    ['Malcolm X', mail('m@example.com', 'Malcolm X')],
    ['a firm called X-Team', mail('jobs@x-team.com', 'X-Team', { text: 'We have a job for you.' })],
    [
      'a receipt with a phone number',
      mail('orders@shop.example', 'Shop', {
        text: 'Thanks for your order. Need a refund? Call us at (800) 555-0199.',
      }),
    ],
  ]
  for (const [name, it] of fine)
    assert.equal(verdict(it), 'ok', `${name}: ${JSON.stringify(judge(it))}`)
})

test('someone I know is never moved, even when something is off', () => {
  const it = mail('jo@example.com', 'Jo Falk', { known: true, head: failed })
  assert.notEqual(verdict(it), 'spam')
  assert.notEqual(verdict(it), 'ok')
})

test('look-alike domains are told apart from real ones', () => {
  for (const one of [
    'paypal.com',
    'mail.paypal.de',
    'amazon.co.uk',
    'facebookmail.com',
    'example.com',
    'apples.example',
    'wiser.example',
    'steamship.example',
    'x.com',
    'help.x.com',
    'x-team.com',
    'xbox.com',
    'patron.com',
    'switch.com',
    'credit.com',
    'steamservice.example',
    'chasecenter.com',
    'metacritic.com',
    'securityweek.com',
    'copyright.gov',
    'zoom.us',
    'www.paypal.com.mcas.ms',
  ])
    assert.equal(imitates(one), '', one)
  for (const one of [
    'paypa1.com',
    'arnazon.com',
    'rnicrosoft.com',
    'paypal-security.com',
    'netfIix.com'.toLowerCase(),
    'linkedln.com',
    'micros0ft.com',
    'policyviolation-x.com',
    'mail.policyviolation-x.com',
    'x-copyright.net',
    'xcopyrightcase.com',
    'x.com-appeal.net',
    'instagramhelpcenter.com',
    'discord-support.net',
    'metacopyright.com',
    'paypal.com.login-check.net',
    'tiktok.policyviolation.com',
    'y0utube.com',
  ])
    assert.ok(imitates(one), one)
})

test('a failed check alone is no alarm if the site says so itself', () => {
  const read = (text: string, gate = 'google.com') =>
    readHead({ 'authentication-results': text }, gate)
  const gmail = (policy: string, spf = 'pass') =>
    read(
      `mx.google.com; spf=${spf} (google.com: domain of a@b.example designates 1.2.3.4 as permitted sender) smtp.mailfrom=a@b.example; dmarc=fail (${policy}) header.from=shop.example`,
    )
  const lax = gmail('p=NONE sp=NONE dis=NONE')
  assert.equal(lax.lax, true)
  assert.equal(read('spf=pass smtp.mailfrom=b.example; dmarc=fail action=none', '').lax, true)
  for (const policy of [
    'p=REJECT sp=REJECT dis=NONE',
    'p=REJECT sp=NONE dis=NONE',
    'p=NONE sp=REJECT dis=REJECT',
    '"p=NONE"',
    '',
  ])
    assert.equal(gmail(policy).lax, false, policy)
  assert.equal(read('mx.google.com; dmarc=pass (p=NONE)').lax, false)
  assert.equal(read('evil.example; dmarc=fail (p=NONE)').lax, false, 'not from our server')
  assert.equal(
    read(
      'mx.google.com; spf=pass (domain of "dmarc=fail (p=NONE)"@evil.example) smtp.mailfrom="; dmarc=fail (p=NONE)"@evil.example; dmarc=fail (p=REJECT) header.from=bank.example',
    ).lax,
    false,
    'a sender can’t write that rule themselves',
  )

  const from = 'noreply@shop.example'
  assert.equal(verdict(mail(from, '', { head: lax })), 'ok')
  assert.equal(verified(lax, from), false, 'it still isn’t confirmed')
  const strict = gmail('p=REJECT sp=REJECT dis=NONE')
  assert.equal(verdict(mail(from, '', { head: strict })), 'danger')
  const warned: [string, Case][] = [
    ['the server isn’t allowed either', mail(from, '', { head: gmail('p=NONE', 'softfail') })],
    ['a famous name', mail('service@paypal.com', '', { head: lax })],
    ['somebody you know', mail('ana@shop.example', 'Ana', { head: lax, known: true })],
    ['your own address', mail('leni@keni.test', 'Leni', { head: lax })],
    [
      'links that go elsewhere',
      mail(from, '', { head: lax, html: '<a href="https://a.example/x">shop.example</a>' }),
    ],
    [
      'answers that go elsewhere',
      mail(from, '', { head: lax, replyTo: [{ name: '', address: 'shop.help@gmail.com' }] }),
    ],
  ]
  for (const [what, it] of warned) assert.notEqual(verdict(it), 'ok', what)
})

test('only the receiving server’s own checks count', () => {
  const real = readHead(
    {
      'authentication-results':
        'mx.host.example; dkim=pass header.i=@shop.example header.s=a; spf=pass smtp.mailfrom=b.shop.example; dmarc=pass (p=REJECT) header.from=shop.example\nforged.example; dmarc=fail',
      'x-spam-status': 'No, score=-2.1',
    },
    'host.example',
  )
  assert.equal(real.dmarc, 'pass')
  assert.equal(real.flagged, -1)
  assert.deepEqual(real.signed, ['shop.example'])
  assert.ok(verified(real, 'news@mail.shop.example'))
  assert.equal(readHead({ 'x-spam-flag': 'YES' }, null).flagged, 1)
  assert.equal(readHead({}, null).flagged, 0)
  assert.equal(
    readHead({ sensitivity: 'Company-Confidential' }, null).sensitive,
    'company-confidential',
  )
})

test('it learns from what gets marked', () => {
  const seen = new Map<string, Count>()
  const total = { spam: 0, ham: 0 }
  const teach = (text: string, kind: 'spam' | 'ham') => {
    total[kind]++
    for (const token of tokensOf({
      from: `a${total[kind]}@${kind}.example`,
      name: '',
      subject: text,
      text,
      html: '',
    })) {
      const one = seen.get(token) ?? { spam: 0, ham: 0 }
      one[kind]++
      seen.set(token, one)
    }
  }
  for (let i = 0; i < 12; i++)
    teach('Exclusive crypto signals channel join our trading group now profit guaranteed', 'spam')
  for (let i = 0; i < 40; i++)
    teach('Notes from the meeting about icons and the ferry on Sunday with everyone', 'ham')
  const like = (text: string) =>
    likeness(
      tokensOf({ from: 'b@new.example', name: '', subject: text, text, html: '' }),
      seen,
      total,
    )
  assert.ok((like('Join our crypto trading channel, guaranteed profit signals') ?? 0) > 0.95)
  assert.ok((like('Notes from the ferry meeting about the icons on Sunday') ?? 1) < 0.1)
  assert.equal(likeness(['a'], seen, { spam: 1, ham: 1 }), null)
})

test('links, domains and logos are read', () => {
  assert.deepEqual(
    linksOf('<a href="https://evil.example/a?b=1&amp;c=2"><b>www.bank.example</b></a>'),
    [{ shown: 'www.bank.example', host: 'evil.example', raw: 'https://evil.example/a?b=1&c=2' }],
  )
  assert.equal(siteOf('news.mail.shop.co.uk'), 'shop.co.uk')
  assert.equal(siteOf('a.b.shop.de'), 'shop.de')
  assert.deepEqual(
    iconsIn(
      '<link rel="icon" sizes="16x16" href="/s.png"><link rel="mask-icon" href="/m.svg"><link href=/t.png rel=apple-touch-icon>',
      new URL('https://shop.example/x/'),
    ),
    ['https://shop.example/t.png', 'https://shop.example/s.png'],
  )
  assert.equal(imageType(Buffer.from('<!doctype html><html><svg></svg></html>')), '')
  assert.equal(
    imageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')),
    'image/svg+xml',
  )
})

const message = (patch: Partial<Message>): Message => ({
  id: 1,
  left: 0,
  known: false,
  messageId: '',
  references: '',
  subject: '',
  from: { name: 'Shop', address: 'orders@shop.example' },
  to: [{ name: '', address: 'leni@keni.test' }],
  cc: [],
  replyTo: [],
  date: 0,
  mine: false,
  unread: false,
  starred: false,
  loaded: true,
  html: '',
  text: '',
  snippet: '',
  attachments: [],
  unsubscribe: '',
  images: false,
  draft: false,
  logo: '',
  verdict: 'ok',
  why: [],
  sensitive: '',
  ...patch,
})

test('mail that can’t be answered says so, and offers who can', () => {
  for (const one of [
    'no-reply@a.example',
    'noreply2@a.example',
    'do_not_reply@a.example',
    'mailer-daemon@a.example',
  ])
    assert.ok(isSilent(one), one)
  for (const one of ['norel@a.example', 'reply@a.example', 'nora@noreply.example'])
    assert.ok(!isSilent(one), one)

  const silent = replyNote(
    message({
      from: { name: 'Shop', address: 'no-reply@shop.example' },
      text: 'Thanks for your order. Questions? Write to help@shop.example.',
    }),
  )
  assert.match(silent?.text ?? '', /no-reply@shop\.example/)
  assert.equal(silent?.other, 'help@shop.example')
  for (const text of [
    'Please do not reply to this email.',
    'This mailbox is not monitored.',
    'Bitte antworten Sie nicht auf diese E-Mail.',
    'Dies ist eine automatische Nachricht. Auf diese E-Mail können wir leider keine Antwort geben.',
    'Merci de ne pas répondre à ce message.',
  ])
    assert.ok(replyNote(message({ text })), text)
  assert.equal(
    replyNote(message({ text: 'Reply to this email and tell me what you think.' })),
    null,
  )
  assert.equal(
    replyNote(
      message({
        from: { name: 'App', address: 'noreply@app.example' },
        replyTo: [{ name: '', address: 'thread+1@app.example' }],
      }),
    ),
    null,
  )
  assert.equal(contactIn(message({ text: 'Your login is leni@keni.test' })), '')
})

test('mail that must not be passed on says so', () => {
  assert.ok(forwardNote(message({ text: 'Please do not forward this message.' })))
  assert.ok(forwardNote(message({ text: 'Bitte nicht weiterleiten.' })))
  assert.match(forwardNote(message({ sensitive: 'confidential' })), /confidential/)
  assert.equal(forwardNote(message({ text: 'Feel free to forward this to a friend.' })), '')
  assert.equal(forwardNote(message({ text: 'Do not forward', mine: true })), '')
})

test('previews show words, not links or code', () => {
  assert.equal(
    preview(
      '<p>Your order is on its way.</p>',
      'View in browser https://a.example/x?y=1\n\nhttps://b.example',
    ),
    'Your order is on its way.',
  )
  assert.equal(
    preview('', 'Hi Leni,\nsee https://example.com/a for more.'),
    'Hi Leni, see for more.',
  )
  assert.equal(
    preview(
      '<div style="display:none">Four essays and a map&nbsp;&zwnj;&nbsp;&zwnj;</div><a href="#">View in browser</a>',
      '',
    ),
    'Four essays and a map',
  )
  assert.equal(
    preview('', 'View this email in your browser\nThe winter issue is here.'),
    'The winter issue is here.',
  )
})
