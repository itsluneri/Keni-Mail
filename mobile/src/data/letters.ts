import type { Attachment, Sorted } from './types.ts'

/** Made-up mail. Nobody in here exists, and .test and .example addresses can’t belong to anyone. */

export const ACCOUNTS = [
  { id: 1, email: 'hello@keni.test', name: 'Leni Sommer', signature: 'Leni' },
  { id: 2, email: 'studio@lunicons.test', name: 'Leni Sommer', signature: 'Leni Sommer, Lunicons' },
]

type File = Omit<Attachment, 'id'>
/** Minutes ago, who wrote it (nothing means you) and what it says. */
type Line = { ago: number; text: string; files?: File[]; unread?: boolean }

export type Seed = {
  account?: number
  who: [name: string, address: string]
  subject: string
  sort?: Sorted
  starred?: boolean
  role?: 'inbox' | 'archive' | 'trash' | 'junk'
  /** Hours from now. */
  snoozed?: number
  done?: boolean
  list?: boolean
  mails: (Line & { me?: true })[]
}

const pdf = (name: string, size: number): File => ({ name, size, type: 'application/pdf' })
const image = (name: string, size: number): File => ({ name, size, type: 'image/jpeg' })

const HOUR = 60
const DAY = 1440

export const SEEDS: Seed[] = [
  {
    who: ['Repo Host', 'no-reply@repo.example'],
    subject: 'Your sign-in code',
    sort: 'notifications',
    mails: [
      {
        ago: 4,
        unread: true,
        text: 'Your sign-in code is 482 913.\n\nIt works for ten minutes. If this wasn’t you, change your password.',
      },
    ],
  },
  {
    who: ['Ida Holm', 'ida@example.com'],
    subject: 'Quick look before lunch?',
    mails: [
      {
        ago: 12,
        unread: true,
        text: 'Hi Leni,\n\nthe signup form is down to three fields now: name, address, password. Everything else moved to the second page.\n\nCould you try it once and tell me if anything feels missing? I’d like to hand it over before lunch.\n\nIda',
        files: [image('signup-3-fields.jpg', 418_000)],
      },
    ],
  },
  {
    who: ['Marek Dvorak', 'marek@example.com'],
    subject: 'Do we still want tabs?',
    mails: [
      {
        ago: 26 * HOUR,
        me: true,
        text: 'Do we still want tabs? I always end up with one, and I doubt I’m alone.',
      },
      {
        ago: 150,
        text: 'Two out of three people never open a second one. The rest use the same two.',
      },
      {
        ago: 95,
        me: true,
        text: 'Then they go. Those two can live in the search field.\n\nI drew two layouts last week. Are you around at ten tomorrow?',
      },
      {
        ago: 41,
        unread: true,
        text: 'Ten works, I’ll set up the room.\n\nCould you bring the version with no toolbar? It grew on me overnight.',
      },
    ],
  },
  {
    who: ['Sofia Reyes', 'sofia@example.com'],
    subject: 'Climbing on Tuesday?',
    mails: [
      {
        ago: 75,
        unread: true,
        text: 'The new hall has a free evening. 19:00 if you’re up for it, Marek is in.\n\nThey rent shoes, so no excuses this time.',
      },
    ],
  },
  {
    who: ['Theo Lambert', 'theo@example.com'],
    subject: 'A label for our honey jars',
    starred: true,
    mails: [
      {
        ago: 130,
        text: 'Hi Leni,\n\nwe keep forty hives outside Lyon, and our jars look like every other jar on the shelf.\n\nWould you like to draw us something better? We bottle in May, so there is no rush, but I’d love to see a first sketch in February.\n\nTheo',
        files: [image('jar-front.jpg', 1_240_000), image('jar-lid.jpg', 860_000)],
      },
    ],
  },
  {
    who: ['Johanna Falk', 'johanna@example.com'],
    subject: 'Sunday’s ferry',
    mails: [{ ago: 236, text: 'We’re on the 10:15, not the 11:15. I have the tickets.' }],
  },
  {
    who: ['The Sunday Margin', 'hello@sundaymargin.example'],
    subject: 'Four essays and a map',
    sort: 'news',
    list: true,
    mails: [
      {
        ago: 200,
        unread: true,
        text: 'This week: a walk along a river that moved, two letters about bread, and a map of every bench in Porto.\n\nThe long one is about lighthouse keepers. It takes eleven minutes, or nine if you skip the storm.\n\nRead this week’s issue: https://example.com/read',
      },
    ],
  },
  {
    who: ['Amara Nwosu', 'amara@example.com'],
    subject: 'Review is at three now',
    starred: true,
    mails: [
      { ago: 280, text: 'Same room, same faces. You’re up second, so there’s time for tea.' },
    ],
  },
  {
    who: ['Cloud Storage', 'billing@storage.example'],
    subject: 'Your receipt for December',
    sort: 'notifications',
    mails: [
      {
        ago: 300,
        text: 'Storage plan with 200 GB.\n€2.99, billed monthly.\n\nYour next payment is on 29 January.',
        files: [pdf('receipt-december.pdf', 64_000)],
      },
    ],
  },
  {
    account: 2,
    who: ['Greta Lindqvist', 'greta@example.com'],
    subject: 'Two projects, one license?',
    mails: [
      {
        ago: 330,
        unread: true,
        text: 'Hello,\n\nwe bought the icon set in autumn and like it a lot. Can we use it in a second project, or do we need another license?\n\nBest,\nGreta',
      },
    ],
  },
  {
    who: ['Papa', 'papa@example.com'],
    subject: 'Pictures from the garden',
    mails: [
      {
        ago: 380,
        text: 'Hello you,\n\nI finally found the button for this. There are nine pictures of the garden and one of the cat, who did not want to be in any of them.\n\nThe roses are the ones you planted.\n\nPapa',
        files: [
          image('garden-1.jpg', 2_310_000),
          image('garden-2.jpg', 1_980_000),
          image('cat.jpg', 1_120_000),
        ],
      },
    ],
  },
  {
    who: ['Parcel Service', 'tracking@parcel.example'],
    subject: 'Parcel 4107 is on its way',
    sort: 'notifications',
    mails: [{ ago: 660, text: 'It should reach you tomorrow between 9 and 12.' }],
  },
  {
    who: ['Lucia Conti', 'lucia@example.com'],
    subject: 'Agreement, ready for you',
    mails: [
      {
        ago: 1560,
        unread: true,
        text: 'Dear Leni,\n\nthe agreement is attached. Please look at section 4 first. It covers who keeps the source files.\n\nIf it reads well to you, sign on the last page and send it back.\n\nLucia Conti',
        files: [pdf('agreement.pdf', 212_000)],
      },
    ],
  },
  {
    who: ['Marek Dvorak', 'marek@example.com'],
    subject: 'What five people told us',
    mails: [
      {
        ago: 1500,
        text: 'Nobody found the archive by themselves. Four of them went for search.\n\nNotes are in the file. Page two is the good one.',
        files: [pdf('interviews.pdf', 540_000)],
      },
    ],
  },
  {
    who: ['Arjun Shah', 'arjun@example.com'],
    subject: 'Your posters are here',
    mails: [
      {
        ago: 1700,
        text: 'All five turned out well. The lighthouse is my favorite. We’re open until seven.',
      },
    ],
  },
  {
    who: ['Repo Host', 'notifications@repo.example'],
    subject: 'Build 880 passed',
    sort: 'notifications',
    mails: [{ ago: 1810, text: 'All checks have passed on main.' }],
  },
  {
    who: ['Type Weekly', 'hello@typeweekly.example'],
    subject: 'Issue 212: small caps',
    sort: 'news',
    list: true,
    mails: [
      {
        ago: 1900,
        unread: true,
        text: 'Real small caps are drawn, not shrunk. Three typefaces that get them right, and one that surprised us.\n\nAlso: a reader sent photos of a pharmacy sign from 1931.\n\nhttps://example.com/212',
      },
    ],
  },
  {
    who: ['House Office', 'office@house.example'],
    subject: 'Water off on Friday',
    sort: 'other',
    mails: [
      {
        ago: 2 * DAY + 200,
        text: 'The water is off on Friday from 8 to 12. Pass this on to anyone who might miss it.',
      },
    ],
  },
  {
    who: ['Nordlicht Store', 'orders@nordlicht.example'],
    subject: 'Your order has shipped',
    sort: 'notifications',
    mails: [
      { ago: 3 * DAY, text: 'Thank you. We are packing one desk lamp and two bulbs.' },
      {
        ago: 2 * DAY + 90,
        text: 'One desk lamp and two bulbs are on their way.\n\nArriving in 3 days, before noon.',
      },
    ],
  },
  {
    who: ['Yuki Mori', 'yuki@example.com'],
    subject: 'That bakery',
    mails: [
      {
        ago: 3 * DAY + 60,
        text: 'It is called Komorebi and it closes at four. Get the one with walnuts.',
      },
    ],
  },
  {
    who: ['Slow Web', 'hello@slowweb.example'],
    subject: 'Pages that load in a blink',
    sort: 'news',
    list: true,
    mails: [{ ago: 4 * DAY, text: 'Ten small sites under 20 KB, and what they left out.' }],
  },
  {
    who: ['Johanna Falk', 'johanna@example.com'],
    subject: 'Spare key',
    mails: [{ ago: 5 * DAY, text: 'I left it with the neighbor on the second floor.' }],
  },
  {
    who: ['Sofia Reyes', 'sofia@example.com'],
    subject: 'Green scarf',
    mails: [{ ago: 8 * DAY, text: 'Found your green one. It has been here since October.' }],
  },
  {
    who: ['House Office', 'office@house.example'],
    subject: 'Bikes in the hallway',
    sort: 'other',
    mails: [
      { ago: 9 * DAY, text: 'The hallway has to stay free. There is room for bikes in the yard.' },
    ],
  },
  {
    who: ['Paper & Pixel', 'hello@paperpixel.example'],
    subject: 'Print is fine',
    sort: 'news',
    list: true,
    mails: [{ ago: 10 * DAY, text: 'Six printers who still answer the phone.' }],
  },
  {
    who: ['Theo Lambert', 'theo@example.com'],
    subject: 'Photos of the jars',
    mails: [
      {
        ago: 11 * DAY,
        text: 'Front, back and lid. The light was not on my side.',
        files: [image('jars.jpg', 1_700_000)],
      },
    ],
  },
  {
    account: 2,
    who: ['Pavel Novak', 'pavel@example.com'],
    subject: 'Thank you for the arrows',
    mails: [{ ago: 12 * DAY, text: 'They fit right in. My boss asked who drew them.' }],
  },

  // Waiting for others
  {
    who: ['Hanna Vogt', 'hanna@printer.example'],
    subject: 'Paper for the postcards',
    mails: [
      {
        ago: 6 * DAY,
        me: true,
        text: 'Hi Hanna,\n\nthe postcards are done. Could you send me two paper samples before we print all of them?\n\nLeni',
      },
    ],
  },
  {
    who: ['Jonas Reuter', 'jonas@example.com'],
    subject: 'Studio on the second floor',
    mails: [
      {
        ago: 1300,
        me: true,
        text: 'Hi Jonas,\n\nis the room next to yours still free? I would like to see it in January.\n\nLeni',
      },
    ],
  },

  // Put away
  {
    who: ['Noah Berg', 'noah@example.com'],
    subject: 'Which transition do you like?',
    snoozed: 20,
    mails: [
      {
        ago: 1800,
        text: 'I recorded both, one quick and one with a little weight. Which one do you like?\n\nClips are here: https://example.com/clips',
      },
    ],
  },
  {
    who: ['Northern Rail', 'tickets@rail.example'],
    subject: 'Your ticket to Kiel',
    sort: 'notifications',
    snoozed: 68,
    mails: [
      {
        ago: 3 * DAY,
        text: 'Coach 21, seat 64. Doors close two minutes before departure.',
        files: [pdf('ticket-kiel.pdf', 98_000)],
      },
    ],
  },
  {
    who: ['Yuki Mori', 'yuki@example.com'],
    subject: 'Tea before I fly?',
    done: true,
    mails: [
      { ago: 2 * DAY, text: 'I’m back in Osaka from the 9th. Is there an afternoon before that?' },
      { ago: 2 * DAY - 120, me: true, text: 'Thursday at four? I’ll bring the walnut one.' },
    ],
  },
  {
    who: ['Amara Nwosu', 'amara@example.com'],
    subject: 'Numbers for January',
    done: true,
    mails: [
      {
        ago: 4 * DAY,
        text: 'I put the draft in the shared folder. Could you check the two cells I guessed?',
      },
    ],
  },
  {
    who: ['Ida Holm', 'ida@example.com'],
    subject: 'Notes from the call',
    role: 'archive',
    mails: [{ ago: 6 * DAY + 300, text: 'Short version: we ship the small one first.' }],
  },
  {
    who: ['Noah Berg', 'noah@example.com'],
    subject: 'Every color lives in one file now',
    role: 'archive',
    mails: [
      { ago: 7 * DAY, text: 'Type and spacing too. Change it once and it changes everywhere.' },
    ],
  },
  {
    who: ['Cloud Storage', 'billing@storage.example'],
    subject: 'Your receipt for November',
    role: 'archive',
    sort: 'notifications',
    mails: [
      {
        ago: 31 * DAY,
        text: 'Storage plan with 200 GB.\n€2.99, billed monthly.',
        files: [pdf('receipt-november.pdf', 64_000)],
      },
    ],
  },
  {
    who: ['Prize Team', 'winner@lucky.example'],
    subject: 'You are the lucky one!!!',
    role: 'junk',
    sort: 'other',
    mails: [{ ago: 700, text: 'Send us your card number to receive your free phone today.' }],
  },
  {
    who: ['Paper & Pixel', 'hello@paperpixel.example'],
    subject: 'Last call for the winter print',
    role: 'trash',
    sort: 'news',
    list: true,
    mails: [{ ago: 5 * DAY, text: 'Forty left, then we wash the screens.' }],
  },
]

/** These arrive one by one when you pull down. */
export const LATER: Seed[] = [
  {
    who: ['Noah Berg', 'noah@example.com'],
    subject: 'The heavy one, please',
    mails: [
      {
        ago: 0,
        unread: true,
        text: 'I showed both to Ida. She wants the one with weight.\n\nCan you live with that?',
      },
    ],
  },
  {
    who: ['Parcel Service', 'tracking@parcel.example'],
    subject: 'Parcel 4107 is at your door',
    sort: 'notifications',
    mails: [{ ago: 0, unread: true, text: 'It lies behind the blue pot.' }],
  },
  {
    who: ['Papa', 'papa@example.com'],
    subject: 'The cat, again',
    mails: [
      {
        ago: 0,
        unread: true,
        text: 'She sat still for once.\n\nPapa',
        files: [image('cat-still.jpg', 1_430_000)],
      },
    ],
  },
]

/** Codes for trying out notifications. */
export const CODES: [name: string, address: string, code: string][] = [
  ['Cloud Storage', 'no-reply@storage.example', '731 064'],
  ['Nordlicht Store', 'no-reply@nordlicht.example', '905 218'],
  ['Repo Host', 'no-reply@repo.example', '116 482'],
]
