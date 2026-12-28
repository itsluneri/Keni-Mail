import { junk, letters, passed } from './demo-letters.ts'
import { AGREEMENT, CAT, GARDEN, INTERVIEWS, MEETING } from './demo-files.ts'
import type { Boxes, Seed } from './servers.ts'

export const DEMO = [
  { email: 'hello@keni.test', name: 'Leni Sommer' },
  { email: 'studio@lunicons.test', name: 'Leni Sommer' },
  { email: 'leni.sommer@mail.test', name: 'Leni Sommer' },
]

const ME = DEMO[0]!.email
const now = Date.now()
const mins = (n: number) => new Date(now - n * 60_000)
const SEEN = ['\\Seen']
const STAR = ['\\Flagged']

const people: Seed[] = [
  {
    from: ['Ida Holm', 'ida@example.com'],
    subject: 'Quick look before lunch?',
    text: 'The signup form is three fields now. Tell me if anything feels missing.',
    at: mins(12),
  },
  {
    from: ['Marek Dvorak', 'marek@example.com'],
    subject: 'Re: Do we still want tabs?',
    text: 'Great, I’ll set up the room.\n\nCould you bring the version with no toolbar? It grew on me overnight.',
    at: mins(41),
    id: '<tabs-4@example.com>',
    parents: ['<tabs-1@keni.test>', '<tabs-2@example.com>', '<tabs-3@keni.test>'],
  },
  {
    from: ['Marek Dvorak', 'marek@example.com'],
    subject: 'Re: Do we still want tabs?',
    text: 'Two out of three people never open a second one. The rest use the same two.',
    at: mins(150),
    id: '<tabs-2@example.com>',
    parents: ['<tabs-1@keni.test>'],
    flags: SEEN,
  },
  {
    from: ['Sofia Reyes', 'sofia@example.com'],
    subject: 'Climbing on Tuesday?',
    text: 'The new hall has a free evening. 19:00 if you’re up for it, Marek is in.',
    at: mins(75),
  },
  {
    from: ['Theo Lambert', 'theo@example.com'],
    subject: 'A label for our honey jars',
    text: 'Hi Leni,\n\nWe keep forty hives outside Lyon and our jars look like every other jar on the shelf.\n\nWould you like to draw us something better?\n\nTheo',
    at: mins(130),
    flags: STAR,
  },
  {
    from: ['Noah Berg', 'noah@example.com'],
    subject: 'Which transition do you like?',
    text: 'I recorded both, one quick and one with a little weight. Clips are inside: https://example.com/clips',
    at: mins(190),
  },
  {
    from: ['Johanna Falk', 'johanna@example.com'],
    subject: 'Sunday’s ferry',
    text: 'We’re on the 10:15, not the 11:15. I have the tickets.',
    at: mins(236),
  },
  {
    from: ['Amara Nwosu', 'amara@example.com'],
    subject: 'Review is at three now',
    text: 'Same room, same faces. You’re up second, so there’s time for tea.',
    at: mins(280),
    flags: STAR,
  },
  {
    from: ['Amara Nwosu', 'amara@example.com'],
    subject: 'Invitation: Icons, second look',
    text: 'Half an hour, so bring your favorites only.',
    at: mins(250),
    files: [{ filename: 'invite.ics', content: MEETING, contentType: 'text/calendar' }],
  },
  {
    from: ['Cloud Storage', 'billing@storage.example'],
    subject: 'Your receipt for December',
    text: 'Storage plan with 200 GB. €2.99, billed monthly.',
    at: mins(300),
    flags: SEEN,
  },
  {
    from: ['Yuki Mori', 'yuki@example.com'],
    subject: 'Tea before I fly?',
    text: 'I’m back in Osaka from the 9th. Any afternoon before that is good.',
    at: mins(330),
  },
  {
    from: ['Papa', 'papa@example.com'],
    subject: 'Pictures from the garden',
    text: 'Hello you, I finally found the button for this. There are nine pictures of the garden and one of the cat, who did not want to be in any of them.',
    at: mins(380),
    files: [
      { filename: 'garden.png', content: GARDEN, contentType: 'image/png' },
      { filename: 'cat.png', content: CAT, contentType: 'image/png' },
      {
        filename: 'names.txt',
        content: 'Beans, dill, three kinds of roses',
        contentType: 'text/plain',
      },
    ],
  },
  {
    from: ['Marek Dvorak', 'marek@example.com'],
    subject: 'What five people told us',
    text: 'Nobody found the archive by themselves. Four of them went for search.',
    at: mins(1500),
    flags: SEEN,
    files: [{ filename: 'interviews.pdf', content: INTERVIEWS, contentType: 'application/pdf' }],
  },
  {
    from: ['Lucia Conti', 'lucia@example.com'],
    subject: 'Agreement, ready for you',
    text: 'Please look at section 4 first. It covers who keeps the source files.',
    at: mins(1560),
    files: [{ filename: 'agreement.pdf', content: AGREEMENT, contentType: 'application/pdf' }],
  },
  {
    from: ['Ida Holm', 'ida@example.com'],
    subject: 'Room for two more icons?',
    text: 'There’s a bit of budget left. I’d love two more in the same style.',
    at: mins(1640),
  },
  {
    from: ['Arjun Shah', 'arjun@example.com'],
    subject: 'Your posters are here',
    text: 'All five turned out well. The lighthouse is my favorite. We’re open until seven.',
    at: mins(1700),
  },
  {
    from: ['Noah Berg', 'noah@example.com'],
    subject: 'Every color lives in one file now',
    text: 'Type and spacing too. Change it once and it changes everywhere.',
    at: mins(1810),
    flags: SEEN,
  },
]

const topics = [
  [
    'Ida Holm',
    'ida@example.com',
    'Notes from the call',
    'Short version: we ship the small one first.',
  ],
  [
    'Sofia Reyes',
    'sofia@example.com',
    'Lost scarf',
    'Is the green one yours? It has been here since October.',
  ],
  [
    'Amara Nwosu',
    'amara@example.com',
    'Numbers for January',
    'I put the draft in the shared folder. Two cells are still guesses.',
  ],
  ['Yuki Mori', 'yuki@example.com', 'That bakery', 'It is called Komorebi and it closes at four.'],
  [
    'Theo Lambert',
    'theo@example.com',
    'Photos of the jars',
    'Front, back and lid. The light was not on my side.',
  ],
  [
    'Johanna Falk',
    'johanna@example.com',
    'Spare key',
    'I left it with the neighbor on the second floor.',
  ],
] as const

const older: Seed[] = Array.from({ length: 14 }, (_, n) => {
  const [name, address, subject, text] = topics[n % topics.length]!
  return {
    from: [name, address],
    subject: n >= topics.length ? `${subject}, again` : subject,
    text,
    at: mins(3000 + n * 700),
    flags: SEEN,
  }
})

const letter = `<html><head><style>body{background:#f4f1ea}.box{max-width:600px;margin:0 auto;background:#fff}</style></head>
<body><table width="600" class="box" cellpadding="24"><tr><td><h1 style="font-family:Georgia">The Sunday Margin</h1>
<p>Four essays and a map. <a href="https://example.com/read">Read this week’s issue</a>.</p>
<img src="https://example.com/cover.jpg" width="552" height="200" alt="Cover"><img src="https://example.com/open.gif" width="1" height="1">
</td></tr></table></body></html>`

const news: Seed[] = [
  'The Sunday Margin',
  'Type Weekly',
  'Slow Web',
  'Paper & Pixel',
  'Field Notes Club',
].map((name, n) => ({
  from: [name, `hello@${name.toLowerCase().replace(/[^a-z]/g, '')}.example`],
  subject: [
    'Four essays and a map',
    'Issue 212: small caps',
    'Pages that load in a blink',
    'Print is fine',
    'What we wrote down in December',
  ][n]!,
  text: 'Read this week’s issue.',
  html: letter,
  at: mins(200 + n * 900),
  headers: {
    ...passed(`${name.toLowerCase().replace(/[^a-z]/g, '')}.example`),
    'List-Unsubscribe':
      n === 1 ? '<mailto:leave@typeweekly.example>' : '<https://example.com/unsubscribe>',
    ...(n === 2 ? {} : { 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }),
  },
  flags: n > 1 ? SEEN : [],
}))

const alerts: Seed[] = Array.from({ length: 11 }, (_, n) => ({
  from:
    n % 2
      ? ['Parcel Service', 'tracking@parcel.example']
      : ['Repo Host', 'notifications@github.com'],
  subject: n % 2 ? `Parcel ${4100 + n} is on its way` : `[keni-mail] Build ${880 - n} passed`,
  text: n % 2 ? 'It should reach you tomorrow between 9 and 12.' : 'All checks have passed.',
  at: mins(260 + n * 400),
  headers: {
    ...passed(n % 2 ? 'parcel.example' : 'github.com'),
    'Auto-Submitted': 'auto-generated',
  },
  flags: SEEN,
}))

const shop: Seed[] = [
  {
    subject: 'Order 302-5518274-1190327 is confirmed',
    text: 'Thank you. We are packing one desk lamp and two bulbs.',
    at: mins(4300),
  },
  {
    subject: 'Your order has shipped',
    text: 'Order 302-5518274-1190327 is on its way.\n\nArriving in 3 days, before noon.',
    at: mins(1450),
  },
  {
    subject: 'Your invoice for order 302-5518274-1190327',
    text: 'Total €64.90, paid by card.',
    at: mins(1440),
  },
].map((one) => ({
  ...one,
  from: ['Nordlicht Store', 'orders@nordlicht.example'],
  headers: { ...passed('nordlicht.example'), 'Auto-Submitted': 'auto-generated' },
  flags: SEEN,
}))

const other: Seed[] = Array.from({ length: 6 }, (_, n) => ({
  from: ['House Office', `office${n}@house.example`],
  to: 'residents@house.example',
  subject: [
    'Water off on Friday',
    'Bikes in the hallway',
    'New bin days',
    'Lift is back',
    'Snow and the front steps',
    'Meeting notes',
  ][n]!,
  text: 'Please pass this on to anyone who might miss it.',
  at: mins(900 + n * 1500),
  flags: SEEN,
}))

const sent: Seed[] = [
  {
    from: ['Leni Sommer', ME],
    to: 'marek@example.com',
    subject: 'Do we still want tabs?',
    text: 'Do we still want tabs? I always end up with one, and I doubt I’m alone.',
    at: mins(200),
    id: '<tabs-1@keni.test>',
    flags: SEEN,
  },
  {
    from: ['Leni Sommer', ME],
    to: 'marek@example.com',
    subject: 'Re: Do we still want tabs?',
    text: 'Then they go. Those two can live in the search field.\n\nI drew two layouts last week. Are you around at ten tomorrow?',
    at: mins(95),
    id: '<tabs-3@keni.test>',
    parents: ['<tabs-1@keni.test>', '<tabs-2@example.com>'],
    flags: SEEN,
  },
  {
    from: ['Leni Sommer', ME],
    to: '"Hanna Vogt" <hanna@printer.example>',
    subject: 'Paper for the postcards',
    text: 'Hi Hanna,\n\nthe postcards are done. Could you send me two paper samples before we print all of them?\n\nLeni',
    at: mins(6 * 1440),
    flags: SEEN,
  },
  {
    from: ['Leni Sommer', ME],
    to: '"Jonas Reuter" <jonas@example.com>',
    subject: 'Studio on the second floor',
    text: 'Hi Jonas,\n\nis the room next to yours still free? I would like to see it in January.\n\nLeni',
    at: mins(1300),
    flags: SEEN,
  },
]

export const demoBoxes: Boxes[] = [
  {
    INBOX: [...people, ...older, ...news, ...alerts, ...shop, ...other, ...letters(mins)],
    Sent: sent,
    Spam: junk(mins),
  },
  {
    INBOX: Array.from({ length: 9 }, (_, n) => ({
      from: ['Icon Customer', `buyer${n}@example.com`],
      subject: `Question about license ${n + 1}`,
      text: 'Can I use the set in two projects?',
      at: mins(400 + n * 800),
      flags: SEEN,
    })),
  },
  {
    INBOX: Array.from({ length: 12 }, (_, n) => ({
      from: ['Old Friend', `friend${n}@example.com`],
      subject: `Hello number ${n + 1}`,
      text: 'It has been a while.',
      at: mins(90 + n * 600),
      flags: n < 3 ? [] : SEEN,
    })),
  },
]

export const demoFolders: Record<string, Seed[]>[] = [
  {
    Receipts: [
      {
        from: ['Cloud Storage', 'billing@storage.example'],
        subject: 'Your receipt for November',
        text: 'Storage plan with 200 GB. €2.99, billed monthly.',
        at: mins(45_000),
        flags: SEEN,
      },
    ],
    Travel: [
      {
        from: ['Northern Rail', 'tickets@rail.example'],
        subject: 'Your ticket to Kiel',
        text: 'Coach 21, seat 64. Doors close two minutes before departure.',
        at: mins(9000),
      },
    ],
    Clients: [],
  },
]
