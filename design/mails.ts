/** All made up, for the look only. The times count back from now, so there is always something new. */
export type Mail = {
  id: string
  /** The account it came to. */
  account: string
  /** Who it is from. For sent mails and drafts, who it goes to. */
  who: string
  subject: string
  text: string
  at: number
  kind: 'important' | 'news' | 'notifications' | 'other'
  place: 'inbox' | 'sent' | 'drafts' | 'snoozed' | 'archive' | 'spam' | 'trash'
  unread: boolean
  starred: boolean
  /** How many mails are in the conversation. */
  count: number
  files: string[]
  /** Bigger than 5 MB. */
  big: boolean
  /** Comes back then. */
  until?: number
}

const KENI = 'hi@keni.app'
const HOME = 'itsluneri@gmail.com'
export const ACCOUNTS = ['All', KENI, HOME]

const HOUR = 60
const DAY = 24 * HOUR
const now = Date.now()
let ids = 0

type More = Partial<Omit<Mail, 'id' | 'account' | 'who' | 'subject' | 'text' | 'at'>>
const mail = (
  ago: number,
  account: string,
  who: string,
  subject: string,
  text: string,
  more: More = {},
): Mail => ({
  id: `m${ids++}`,
  account,
  who,
  subject,
  text,
  at: now - ago * 60_000,
  kind: 'important',
  place: 'inbox',
  unread: false,
  starred: false,
  count: 1,
  files: [],
  big: false,
  ...more,
})

const NEW = { unread: true }
const files = (...names: string[]) => ({ files: names })
const note = { kind: 'notifications' } as const
const news = { kind: 'news' } as const
const other = { kind: 'other' } as const

/** Comes in once the page has synced. */
export const LATEST = mail(
  0,
  KENI,
  'Jonas Reuter',
  'The room next to mine',
  'It’s free from January. Come by on Thursday and I’ll show you, but bring a jacket, the heating has its own opinion.',
  NEW,
)

export const MAILS: Mail[] = [
  mail(
    6,
    KENI,
    'Ida Holm',
    'Quick look before I put it live?',
    'The signup form is three fields now. Tell me if anything feels missing, otherwise it goes out tomorrow morning. Marek already looked at it on his phone and only found one typo, which is gone.',
    NEW,
  ),
  mail(
    23,
    KENI,
    'Marek Dvorak',
    'Do we still want tabs?',
    'Great, I’ll set up the room. Could you bring the version with no toolbar? It grew on me overnight, and Noah wants to see it too. If we’re quick, we can still try the one with the big list.',
    { ...NEW, count: 4 },
  ),
  mail(
    51,
    HOME,
    'Papa',
    'Pictures from the garden',
    'Hello you, I finally found the button for this. There are nine pictures of the garden and one of the cat, who did not want to be in any of them.',
    { ...NEW, ...files('garden 1.jpg', ...Array.from({ length: 9 }, () => '')), big: true },
  ),
  mail(
    78,
    HOME,
    'IKEA',
    'Your order 20418',
    'Thanks for your order. One desk lamp in moss green and two bulbs leave our warehouse tomorrow. You’ll get the tracking number as soon as they do. If you want to change anything, please write to us before eight in the evening.',
    note,
  ),
  mail(
    2 * HOUR - 8,
    HOME,
    'Sofia Reyes',
    'Climbing on Tuesday?',
    'The new hall has a free evening. 19:00 if you’re up for it, Marek is in and I can bring the spare shoes.',
    NEW,
  ),
  mail(
    3 * HOUR - 21,
    KENI,
    'Theo Lambert',
    'A label for our honey jars',
    'We keep forty hives outside Lyon and our jars look like every other jar on the shelf. Would you like to draw us something better? There’s no hurry, the next honey is in May, and we’d pay you in money and in honey.',
    { ...NEW, starred: true },
  ),
  mail(
    3 * HOUR + 34,
    KENI,
    'GitHub',
    'Build 880 passed',
    'All 210 checks passed in 3 minutes and 12 seconds.',
    note,
  ),
  mail(
    4 * HOUR + 17,
    HOME,
    'The Sunday Margin',
    'Four essays and a map',
    'This week: a lighthouse that moved twice, why old recipes never say how long, and a map of every bench in one small town, drawn by the man who paints them each spring.',
    { ...NEW, ...news },
  ),
  mail(
    5 * HOUR + 12,
    HOME,
    'Johanna Falk',
    'Sunday’s ferry',
    'We’re on the 10:15, not the 11:15. I have the tickets on my phone, so just don’t be late.',
    { count: 2 },
  ),
  mail(
    6 * HOUR + 3,
    KENI,
    'Apple',
    'Your receipt for December',
    'iCloud+ with 200 GB, €2.99, paid by card. The next payment is on 30 January.',
    { ...note, ...files('receipt.pdf') },
  ),
  mail(
    7 * HOUR + 26,
    KENI,
    'Amara Nwosu',
    'Review is at three now',
    'Same room, same faces. You’re up second, so there’s time for tea.',
    { starred: true },
  ),
  mail(
    8 * HOUR + 9,
    HOME,
    'House Office',
    'Water off on Friday',
    'The water will be off in the whole building on Friday between 8 and 11. Please pass this on to anyone who might miss it.',
    other,
  ),

  mail(
    DAY - 2 * HOUR + 14,
    KENI,
    'Lucia Conti',
    'Agreement, ready for you',
    'Please look at section 4 first. It covers who keeps the source files, and I think that’s the only part we still need to talk about. Everything else is what we said on the phone.',
    { ...NEW, ...files('agreement.pdf') },
  ),
  mail(
    DAY + 25,
    KENI,
    'Noah Berg',
    'Which one do you like?',
    'I recorded both, one quick and one with a little weight. The second one starts at 0:08, watch the corner.',
    { ...files('quick.mp4', 'slow.mp4'), big: true },
  ),
  mail(
    DAY + 2 * HOUR + 41,
    HOME,
    'DHL',
    'Parcel 4101 is on its way',
    'It should reach you tomorrow between 9 and 12. If nobody is home, we’ll leave it with a neighbor.',
    note,
  ),
  mail(
    DAY + 4 * HOUR + 5,
    KENI,
    'Figma',
    'Small caps, and when to leave them alone',
    'When to use them, when to leave them alone, and three fonts that draw them properly instead of shrinking the big ones.',
    { ...NEW, ...news },
  ),
  mail(
    DAY + 5 * HOUR + 38,
    HOME,
    'Arjun Shah',
    'Your posters are here',
    'All five turned out well. The lighthouse is my favorite. We’re open until seven if you want to pick them up today.',
  ),
  mail(
    DAY + 7 * HOUR + 11,
    HOME,
    'Yuki Mori',
    'Tea before I fly?',
    'I’m back in Osaka from the 9th. Any afternoon before that is good, and I still have your umbrella.',
    { count: 2 },
  ),
  mail(
    DAY + 8 * HOUR + 52,
    KENI,
    'GitHub',
    'Build 878 failed',
    '2 of 210 checks failed: the list keeps its place after a reload, and the same in a small window.',
    note,
  ),

  mail(
    2 * DAY + 3 * HOUR,
    KENI,
    'Ida Holm',
    'Room for two more icons?',
    'There’s a bit of budget left. I’d love two more in the same style, maybe a kettle and a bicycle.',
    { count: 3 },
  ),
  mail(
    2 * DAY + 6 * HOUR + 18,
    KENI,
    'Marek Dvorak',
    'What five people told us',
    'Nobody found the archive by themselves, four of them went for search. My notes and the recordings are attached, the third one is the best, she talks to the screen the whole time.',
    { ...files('five people.pdf', 'recordings.zip'), big: true, starred: true },
  ),
  mail(
    3 * DAY + 2 * HOUR + 44,
    HOME,
    'Cloudflare',
    'Pages that load in a blink',
    'Three small changes that make every page faster, tried out on a weather report that is one sentence long.',
    news,
  ),
  mail(
    3 * DAY + 5 * HOUR + 7,
    HOME,
    'House Office',
    'Bikes in the hallway',
    'There are four bikes in the hallway again. Please move yours to the yard by the weekend.',
    other,
  ),
  mail(
    4 * DAY + 1 * HOUR + 32,
    KENI,
    'Amara Nwosu',
    'Numbers for January',
    'I put the draft in the shared folder. Two cells are still guesses, they’re the yellow ones.',
    { count: 3 },
  ),
  mail(
    4 * DAY + 8 * HOUR + 20,
    HOME,
    'Papa',
    'The 24th',
    'Your aunt brings the potatoes and your brother the wine, so bring nothing but yourself. And maybe the good knife.',
    { count: 5 },
  ),

  mail(
    6 * DAY + 4 * HOUR,
    HOME,
    'Paper & Pixel',
    'Print is fine',
    'A printer in Porto on why she never says no to a strange format, and what that costs her.',
    news,
  ),
  mail(
    7 * DAY + 3 * HOUR + 9,
    KENI,
    'Theo Lambert',
    'Photos of the jars',
    'Front, back and lid. The light was not on my side, but you can see how much room there is for the label.',
    files('front.jpg', 'back.jpg', 'lid.jpg'),
  ),
  mail(
    7 * DAY + 9 * HOUR + 51,
    HOME,
    'Sofia Reyes',
    'Lost scarf',
    'Is the green one yours? It has been hanging on my chair since October.',
  ),
  mail(
    8 * DAY + 5 * HOUR + 30,
    KENI,
    'GitHub',
    'New sign-in from Windows',
    'Somebody signed in to your account from Windows. If that was you, you don’t have to do anything.',
    note,
  ),
  mail(
    9 * DAY + 2 * HOUR + 16,
    HOME,
    'Northwind',
    'Winter is half price',
    'Every coat, every jumper, until Sunday at midnight. The wool socks are already gone, sorry.',
    news,
  ),
  mail(
    10 * DAY + 6 * HOUR + 2,
    HOME,
    'Johanna Falk',
    'Spare key',
    'I left it with the neighbor on the second floor, the one with the loud parrot.',
  ),
  mail(
    12 * DAY + 1 * HOUR + 47,
    KENI,
    'Noah Berg',
    'Every color lives in one file now',
    'Type and spacing too. Change it once and it changes everywhere.',
    { count: 2 },
  ),
  mail(
    13 * DAY + 4 * HOUR + 25,
    HOME,
    'House Office',
    'Snow and the front steps',
    'It’s your week for the front steps. The shovel and the salt are behind the door to the cellar.',
    other,
  ),
  mail(
    15 * DAY + 7 * HOUR + 13,
    KENI,
    'Ida Holm',
    'Notes from the call',
    'Short version: we ship the small one first. The long version is attached and has a drawing.',
    files('notes.pdf'),
  ),
  mail(
    17 * DAY + 3 * HOUR + 58,
    HOME,
    'Yuki Mori',
    'That bakery',
    'It’s called Komorebi and it closes at four. Get the one with black sesame.',
    { starred: true },
  ),
  mail(
    20 * DAY + 2 * HOUR + 36,
    KENI,
    'Apple',
    'You’ve used 164 of 200 GB',
    'At this pace there’s room until March. The three biggest folders are Recordings, Old laptop and Posters.',
    note,
  ),
  mail(
    24 * DAY + 5 * HOUR + 19,
    HOME,
    'IKEA',
    'Your invoice for order 19877',
    'One wall shelf, €64.90, paid by card. The invoice is attached.',
    { ...note, ...files('invoice.pdf') },
  ),
  mail(
    33 * DAY + 4 * HOUR,
    KENI,
    'Hanna Vogt',
    'Paper for the postcards',
    'I put two samples in the post, one smooth and one that feels like an old book. Take the second one.',
    { count: 4 },
  ),
  mail(
    38 * DAY + 6 * HOUR + 40,
    HOME,
    'Field Notes Club',
    'What we wrote down in November',
    'Twelve members, twelve pages. Somebody drew every dog they met for a month.',
    news,
  ),
  mail(
    47 * DAY + 2 * HOUR + 22,
    KENI,
    'Lucia Conti',
    'Good to meet you',
    'I’ll send the agreement in December, there’s no hurry from our side.',
  ),

  // The other mailboxes.
  mail(
    96,
    KENI,
    'Ida Holm',
    'Room for two more icons?',
    'Yes to the kettle. For the bicycle I need a day longer, the wheels never look right at that size.',
    { place: 'sent', count: 3 },
  ),
  mail(
    9 * HOUR + 44,
    HOME,
    'Johanna Falk',
    'Sunday’s ferry',
    'Good that you checked. I’ll be at the pier at ten with coffee.',
    { place: 'sent', count: 2 },
  ),
  mail(
    DAY + 3 * HOUR + 20,
    KENI,
    'Jonas Reuter',
    'Studio on the second floor',
    'Is the room next to yours still free? I’d like to see it in January.',
    { place: 'sent' },
  ),
  mail(
    3 * DAY + 4 * HOUR + 12,
    HOME,
    'Papa',
    'The 24th',
    'I’ll bring the knife. Is it all right if I come a day early?',
    { place: 'sent', count: 5 },
  ),
  mail(
    8 * DAY + 2 * HOUR + 6,
    KENI,
    'Theo Lambert',
    'Photos of the jars',
    'Thank you, that’s plenty of room. You’ll have three ideas from me in the first week of January.',
    { place: 'sent' },
  ),
  mail(
    34 * DAY,
    KENI,
    'Hanna Vogt',
    'Paper for the postcards',
    'The postcards are done. Could you send me two samples before we print all of them?',
    { place: 'sent', count: 4 },
  ),
  mail(
    42,
    KENI,
    'Theo Lambert',
    'Three ideas for the label',
    'Here are three ways to go. The first one is only your name and a lot of yellow,',
    { place: 'drafts', ...files('three ideas.pdf') },
  ),
  mail(2 * DAY + 1 * HOUR, HOME, '', '', 'Things for the new flat: lamp, hooks, a real door mat', {
    place: 'drafts',
  }),
  mail(
    DAY + 6 * HOUR,
    KENI,
    'Vera Lang',
    'Offer for the harbor project',
    'Here are the numbers we talked about. Please don’t pass this on, the board hasn’t seen it yet.',
    {
      place: 'snoozed',
      ...files('offer.pdf'),
      until: new Date(now + DAY * 60_000).setHours(8, 0, 0, 0),
    },
  ),
  mail(
    5 * DAY + 3 * HOUR,
    KENI,
    'Figma',
    'How nine people draw an ampersand',
    'Nobody agrees on how to draw it, so we asked nine people to try.',
    { place: 'archive', ...news },
  ),
  mail(
    11 * DAY + 2 * HOUR + 31,
    HOME,
    'Arjun Shah',
    'Prices for five posters',
    '50 by 70, matte, €18 each. If you take ten, I’ll do them for €15.',
    { place: 'archive', count: 2 },
  ),
  mail(
    12 * DAY + 5 * HOUR,
    HOME,
    'The Sunday Margin',
    'Three essays and a recipe',
    'This week: the last ferry of the season, how to fold a map, and soup for people who can’t cook soup.',
    { place: 'archive', ...news },
  ),
  mail(
    14 * DAY + 1 * HOUR + 15,
    HOME,
    'DHL',
    'Parcel 4063 was delivered',
    'We left it with your neighbor on the second floor.',
    { place: 'archive', ...note },
  ),
  mail(
    19 * DAY + 6 * HOUR + 3,
    KENI,
    'Amara Nwosu',
    'Numbers for December',
    'All green this time. The only surprise is how many people write to us on Sundays.',
    { place: 'archive', ...files('december.xlsx') },
  ),
  mail(
    26 * DAY + 4 * HOUR + 28,
    HOME,
    'Cloudflare',
    'A shop with four things',
    'How a shop that sells exactly four things got through its busiest day of the year.',
    { place: 'archive', ...news },
  ),
  mail(
    51 * DAY + 3 * HOUR,
    KENI,
    'Marek Dvorak',
    'Where do we put search?',
    'At the top, then in the middle, then at the top again. Let’s try it on people instead of on each other.',
    { place: 'archive', count: 7 },
  ),
  mail(
    3 * HOUR + 2,
    HOME,
    'Prize Center',
    'YOU HAVE WON 850,000 DOLLARS!!!',
    'Congratulations, you are the lucky winner. Send your bank details today to claim your prize.',
    { place: 'spam', ...NEW, ...other },
  ),
  mail(
    DAY + 9 * HOUR,
    KENI,
    'Domain Center',
    'Final notice for keni.app',
    'Your domain expires today. Pay within 24 hours or it will be sold to somebody else.',
    { place: 'spam', ...NEW, ...other },
  ),
  mail(
    4 * DAY + 2 * HOUR,
    HOME,
    'Parcel Customs',
    'Your package is waiting',
    'A small fee of €1.99 is missing. Click here to release your package.',
    { place: 'spam', ...NEW, ...other },
  ),
  mail(
    DAY + 1 * HOUR + 8,
    HOME,
    'Northwind',
    'You left something behind',
    'One pair of wool socks is still in your basket.',
    { place: 'trash', ...news },
  ),
  mail(
    5 * DAY + 7 * HOUR,
    KENI,
    'GitHub',
    'Build 861 passed',
    'All 207 checks passed in 3 minutes and 40 seconds.',
    { place: 'trash', ...note },
  ),
]

/** Every mailbox shows a part of them. */
export function isIn(mail: Mail, box: string) {
  const { place, kind } = mail
  if (box === 'Inbox') return place === 'inbox'
  if (box === 'Starred') return mail.starred && place !== 'trash' && place !== 'spam'
  if (box === 'Newsletters') return kind === 'news' && place !== 'trash' && place !== 'spam'
  const name = box.toLowerCase()
  return place === name || (place === 'inbox' && kind === name)
}

/** Mails that are somewhere else already go back to the inbox instead. */
export const putAway = (mails: Mail[]) =>
  mails.every(({ place }) => place === 'inbox' || place === 'sent') ? 'archive' : 'inbox'

/** The number in the menu: what waits there. Of drafts and snoozed mails that is all of them. */
export const waiting = (mails: Mail[], box: string) =>
  mails.filter((mail) => isIn(mail, box) && (mail.unread || box === 'Drafts' || box === 'Snoozed'))
    .length

const midnight = (days: number, months = 0, years = 0) => {
  const day = new Date()
  return new Date(day.getFullYear() - years, day.getMonth() - months, day.getDate() - days)
}

export const DAYS: Record<string, Date> = {
  today: midnight(0),
  yesterday: midnight(1),
  'a week ago': midnight(7),
  'a month ago': midnight(0, 1),
  'a year ago': midnight(0, 0, 1),
}

/** People you write with, the last ones first. */
export const PEOPLE = [
  ...new Set(MAILS.filter((m) => m.kind === 'important' && m.who).map((m) => m.who)),
]
  .filter((who) => who !== 'Vera Lang')
  .map((name) => ({ name, more: `${name.split(' ')[0]!.toLowerCase()}@example.com` }))

/** What stands in the search: words, and tags like `from:` with their value. */
export type Query = { text: string; tags: { word: string; value?: string }[] }

export function fits(mail: Mail, { text, tags }: Query) {
  const has = (where: string, what: string) => where.toLowerCase().includes(what.toLowerCase())
  const mine = mail.place === 'sent' || mail.place === 'drafts'
  return (
    text
      .split(/\s+/)
      .every((word) =>
        has(`${mail.who} ${mail.subject} ${mail.text} ${mail.files.join(' ')}`, word),
      ) &&
    tags.every(({ word, value }) => {
      if (word === 'is:unread') return mail.unread
      if (word === 'is:starred') return mail.starred
      if (word === 'has:attachment') return mail.files.length > 0
      if (word === 'larger:5mb') return mail.big
      if (!value) return true
      if (word === 'from:') return !mine && has(mail.who, value)
      if (word === 'to:') return mine ? has(mail.who, value) : has(mail.account, value)
      if (word === 'subject:') return has(mail.subject, value)
      const day = (DAYS[value] ?? new Date(value)).getTime()
      if (Number.isNaN(day)) return true
      return word === 'after:' ? mail.at >= day : mail.at < day
    })
  )
}

const SITES: Partial<Record<string, string>> = {
  IKEA: 'ikea.com',
  GitHub: 'github.com',
  Apple: 'apple.com',
  DHL: 'dhl.com',
  Figma: 'figma.com',
  Cloudflare: 'cloudflare.com',
  'The Sunday Margin': 'substack.com',
  'Paper & Pixel': 'substack.com',
}

/** The site whose logo a mail gets. Spam gets none, whoever it says it is from. */
export const siteOf = ({ who, place }: Mail) => (place === 'spam' ? undefined : SITES[who])
