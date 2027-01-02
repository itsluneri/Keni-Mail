import { judge, type Head } from '../src/engine/spam.ts'
import { endOf } from '../src/shared/files.ts'
import { isCalendar, readInvite } from '../src/shared/invite.ts'
import { kindOf, wants } from '../src/shared/sense.ts'
import type {
  Address,
  Attachment,
  InviteCard,
  Message,
  Rewrite,
  Task,
  Thread,
  Verdict,
} from '../src/shared/types.ts'
import { BEAT, first, talk, type Said } from './asks.ts'
import { desk } from './desk.ts'
import { LETTERS, photo, pictureOf } from './letters.ts'
import logos from './logos.json'
import { DAYS, post, type Mail, type Query } from './mails.ts'
import { LATEST, MAILS, siteOfMade } from './made-mails.ts'
import { makePdf, type Line } from './pdf.ts'
import { REWRITES } from './rewrites.ts'
import { settings, type Settings } from './settings.ts'
import { arrange, isHere, waiting, fitsCustom } from './sorting.ts'
import { aiApps, type Newsletter, type Source, type Where } from './source.ts'
import { blank as blankMessage, TYPES } from './threads.ts'

/**
 * Everything on the design page is made up here: whole conversations, files and what the AI says, in the shape the
 * app has it. Whether a mail is safe, what it is about and what it wants is worked out by the app's own rules.
 */

const HOUR = 60
const DAY = 24 * HOUR

const ADDRESSES: Record<string, string> = {
  IKEA: 'no-reply@ikea.com',
  GitHub: 'noreply@github.com',
  Apple: 'no_reply@email.apple.com',
  DHL: 'noreply@dhl.com',
  Figma: 'news@figma.com',
  Cloudflare: 'news@cloudflare.com',
  'The Sunday Margin': 'thesundaymargin@substack.com',
  'Paper & Pixel': 'paperandpixel@substack.com',
  'Field Notes Club': 'hello@fieldnotes.example',
  Northwind: 'news@northwind.example',
  'House Office': 'office@elbhof.example',
  'Prize Center': 'win@prize-center.example',
  'Domain Center': 'billing@domain-center.example',
  'Parcel Customs': 'service@dh1.example',
}
const addressAt = (who: string) =>
  ADDRESSES[who] ?? `${who.split(' ')[0]!.toLowerCase()}@example.com`
const person = (name: string): Address => ({ name, address: addressAt(name) })

const isMine = (mail: Mail) => mail.place === 'sent' || mail.place === 'drafts'

/** It gave its name to the check, and the check was fine. */
const SURE: Head = {
  spf: 'pass',
  dkim: 'pass',
  dmarc: 'pass',
  signed: [],
  flagged: 0,
  bulk: false,
  auto: false,
  sensitive: '',
}

const FINE = { verdict: 'ok' as Verdict, why: [] as string[] }
const judged = new WeakMap<Mail, { verdict: Verdict; why: string[] }>()

/** What the app's spam check says about a mail. */
function verdictOf(mail: Mail) {
  if (settings.get().spam === 'off' && mail.place !== 'spam') return FINE
  const known = judged.get(mail)
  if (known) return known
  const letter = LETTERS[mail.subject]
  const address = mail.from ?? addressAt(mail.who)
  const spam = MAILS.some((one) => one.subject === mail.subject && one.place === 'spam')
  const said =
    isMine(mail) || mail.trusted || !mail.who
      ? { verdict: 'ok' as const, why: [] }
      : judge({
          me: mail.account,
          myName: '',
          from: { name: mail.who, address },
          replyTo: [],
          subject: mail.subject,
          text: letter?.text ?? mail.text,
          html: letter?.html ?? '',
          files: mail.files.map((name) => ({ name })),
          head: spam ? null : { ...SURE, bulk: mail.kind === 'news' },
          known: !spam && !mail.from,
          answersMe: false,
          received: 0,
          trust: 0,
          twin: mail.from ? addressAt(mail.who) : '',
          learned: spam && mail.who === 'Prize Center' ? 0.995 : null,
        })
  judged.set(mail, said)
  return said
}

/** The one somebody has chosen, or the one that fits. */
function labelOf(mail: Mail) {
  if (mail.label !== undefined) return mail.label
  if (isMine(mail) || mail.place === 'spam') return 0
  const kind = kindOf({
    subject: mail.subject,
    text: mail.text,
    from: mail.who,
    files: mail.files,
    machine: mail.kind !== 'important',
  })
  return settings.get().labels.find((one) => one.kind === kind && one.on)?.id ?? 0
}

const KB = 1000
const MB = 1000 * KB
const SIZES: Record<string, number> = {
  'receipt.pdf': 48 * KB,
  'agreement.pdf': 214 * KB,
  'quick.mp4': 8.4 * MB,
  'slow.mp4': 11.2 * MB,
  'five people.pdf': 1.3 * MB,
  'recordings.zip': 92.6 * MB,
  'notes.pdf': 380 * KB,
  'invoice.pdf': 61 * KB,
  'three ideas.pdf': 2.7 * MB,
  'offer.pdf': 156 * KB,
  'december.xlsx': 34 * KB,
  'invoice.pdf.exe': 1.9 * MB,
  'invite.ics': 2 * KB,
}

const fileIds = new Map<string, number>()
const fileOf = (mail: Mail, name: string): Attachment => {
  const key = `${mail.id}/${name}`
  if (!fileIds.has(key)) fileIds.set(key, fileIds.size + 1)
  const id = fileIds.get(key)!
  return {
    id,
    name,
    type: TYPES[endOf(name)] ?? 'application/octet-stream',
    // Photos are all a little different.
    size: SIZES[name] ?? (2.1 + ((id * 37) % 23) / 10) * MB,
    cid: '',
    inline: false,
  }
}

const PAPERS: Record<string, [title: string, lines: Line[]]> = {
  'agreement.pdf': [
    'Agreement',
    [
      'Between Lucia Conti and Keni, about the drawings for the harbor book.',
      { head: '1. The work' },
      'Twelve drawings in two colors, delivered by the end of March.',
      { head: '2. The price' },
      'Half of it is paid at the start, the other half once all twelve are there.',
      { head: '3. Changes' },
      'Two rounds are included. Everything after that is paid by the hour.',
      { head: '4. The source files' },
      'They stay with the person who drew them. The book may use the drawings for as long as it is printed.',
      { head: '5. If something goes wrong' },
      'Both sides call each other first.',
    ],
  ],
  'receipt.pdf': [
    'Receipt',
    [
      'December',
      ['iCloud+ with 200 GB', '€2.99'],
      ['Tax in it', '€0.48'],
      ['Total', '€2.99', true],
      'Paid by card. Thank you.',
    ],
  ],
  'invoice.pdf': [
    'Invoice',
    [
      'Order 19877',
      ['Wall shelf', '€64.90'],
      ['Delivery', '€0.00'],
      ['Total', '€64.90', true],
      'Paid by card.',
    ],
  ],
  'notes.pdf': [
    'Notes from the call',
    [
      { head: 'What we decided' },
      'We ship the small one first. It has the form, the list and nothing else.',
      { head: 'What is still open' },
      'Who writes the first mail that people get, and whether it needs a picture.',
      { head: 'Next call' },
      'Thursday at ten.',
    ],
  ],
  'five people.pdf': [
    'What five people told us',
    [
      { head: 'The archive' },
      'Nobody found it by themselves. Four of five went for search and were happy with that.',
      { head: 'The list' },
      'Everyone scrolled first and read later. The day headings were noticed by three.',
      { head: 'In their words' },
      '“I don’t want to clean up. I want it to be clean.”',
    ],
  ],
  'three ideas.pdf': [
    'Three ideas',
    [
      { head: 'One' },
      'Only the name, and a lot of yellow.',
      { head: 'Two' },
      'A map of the forty hives.',
      { head: 'Three' },
      'One bee, very small, in the corner.',
    ],
  ],
  'offer.pdf': [
    'Offer',
    [
      'For the harbor project',
      ['Drawings', '€4,800'],
      ['Printing', '€2,150'],
      ['Total', '€6,950', true],
      'Good until the end of January.',
    ],
  ],
}

const papers = new Map<string, string>()
const added = new Map<string, string>()
/** Pictures from this computer that were put on a mail here. */

/** Where the bytes of a file are. The app asks its engine for them. */
function contentOf({ name }: { name: string }) {
  const own = added.get(name)
  if (own) return own
  const picture = photo(name.replace(/ /g, '-').replace(/\.jpg$/, ''))
  if (picture) return picture
  const paper = PAPERS[name]
  if (!paper) return ''
  if (!papers.has(name)) papers.set(name, URL.createObjectURL(makePdf(...paper)))
  return papers.get(name)!
}

const stamp = (at: Date) => at.toISOString().replace(/[-:]|\.\d+/g, '')

/** A calendar file, as another mail program sends it. */
function calendar() {
  const start = new Date()
  if (start.getHours() > 13) start.setDate(start.getDate() + 1)
  start.setHours(15, 0, 0, 0)
  return `BEGIN:VCALENDAR
VERSION:2.0
METHOD:REQUEST
BEGIN:VEVENT
UID:review@example.com
SEQUENCE:2
DTSTART:${stamp(start)}
DTEND:${stamp(new Date(start.getTime() + 45 * 60_000))}
SUMMARY:Review\\, second look
LOCATION:Small room\\, second floor
X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij
ORGANIZER;CN=Amara Nwosu:mailto:amara@example.com
ATTENDEE;PARTSTAT=NEEDS-ACTION:mailto:hi@keni.app
ATTENDEE;CN=Marek Dvorak;PARTSTAT=ACCEPTED:mailto:marek@example.com
ATTENDEE;CN=Ida Holm;PARTSTAT=TENTATIVE:mailto:ida@example.com
END:VEVENT
END:VCALENDAR`
}

/** The event in a mail, read from its calendar file. */
function inviteOf(message: Message): InviteCard | null {
  const file = message.attachments.find(isCalendar)
  const invite = file && readInvite(calendar())
  return invite ? { ...invite, answer: '', fileId: file.id } : null
}

/** The pictures that came along inside a mail, by the names it calls them. */
async function inlineOf(message: Message): Promise<Record<string, string>> {
  const all = Object.entries(LETTERS[message.subject]?.inline ?? {})
  return Object.fromEntries(
    await Promise.all(all.map(async ([cid, name]) => [cid, await pictureOf(name)] as const)),
  )
}

const number = (mail: Mail, n = 0) => Number(mail.id.replace(/\D/g, '')) * 100 + n

/** Shops and tools whose pictures somebody has allowed already. */
const TRUSTED = ['IKEA', 'DHL', 'GitHub', 'Apple']

function messageOf(mail: Mail): Message {
  const mine = isMine(mail)
  const letter = mine ? undefined : LETTERS[mail.subject]
  const me = { name: '', address: mail.account }
  const id = number(mail)
  return {
    ...blankMessage,
    id,
    messageId: `<${id}@example.com>`,
    subject: mail.subject,
    from: mine ? me : { name: mail.who, address: mail.from ?? addressAt(mail.who) },
    to: mine ? (mail.who ? [person(mail.who)] : []) : [me],
    cc: (letter?.cc ?? []).map(person),
    date: mail.at,
    mine,
    unread: mail.unread,
    starred: mail.starred,
    html: letter?.html ?? '',
    text: letter?.text ?? mail.text,
    snippet: mail.text,
    attachments: mail.files.map((name) => fileOf(mail, name)),
    unsubscribe: mail.kind === 'news' && !mine ? 'https://example.com/leave' : '',
    left: mail.left ?? 0,
    images: mail.pictures ?? (settings.get().pictures || TRUSTED.includes(mail.who)),
    logo: mine ? '' : (siteOfMade(mail) ?? ''),
    ...verdictOf(mail),
    sensitive: letter?.sensitive ?? '',
  }
}

type Before = [who: string, minutes: number, text: string]

/** What was written before, the oldest first, with how long before the last one. No name is you. */
const EARLIER: Record<string, Before[]> = {
  'Do we still want tabs?': [
    [
      '',
      5 * HOUR,
      'I tried the window without tabs all morning and didn’t miss them once. Do we still want them?',
    ],
    [
      'Marek Dvorak',
      3 * HOUR,
      'Two out of three people never open a second one. The rest always use the same two.',
    ],
    ['', 2 * HOUR, 'Then let’s show both to somebody on Thursday. Is the big room free?'],
  ],
  'Room for two more icons?': [
    ['Ida Holm', 2 * DAY, 'The set looks lovely in the app. Everyone here has a favorite already.'],
    ['', DAY, 'That’s good to hear. Mine is the envelope.'],
  ],
  'Numbers for January': [
    ['Amara Nwosu', 9 * HOUR, 'Do you have your hours for January yet? A guess is fine.'],
    ['', 6 * HOUR, 'About sixty, maybe a few more if the label works out.'],
  ],
  'The 24th': [
    ['Papa', 3 * DAY, 'Are you coming on the 24th? We eat at six, like always.'],
    ['', 3 * DAY - 2 * HOUR, 'Of course. What can I bring?'],
    ['Papa', 2 * DAY, 'I have to ask your aunt, she has a list.'],
    ['', DAY, 'She always has a list.'],
  ],
  'Sunday’s ferry': [
    ['Johanna Falk', 5 * HOUR, 'Are you sure it’s the 11:15? I’ll check the tickets tonight.'],
  ],
  'Tea before I fly?': [['', 4 * HOUR, 'When do you leave? I’d like to see you before that.']],
  'Every color lives in one file now': [
    ['', 7 * HOUR, 'I changed one blue today and had to do it in eleven places.'],
  ],
  'Paper for the postcards': [
    ['Hanna Vogt', 6 * DAY, 'We have a new paper that could be good for your postcards.'],
    ['', 5 * DAY, 'That sounds good. I’m still drawing the last two.'],
    ['Hanna Vogt', 4 * DAY, 'Take your time, it isn’t going anywhere.'],
  ],
  'Prices for five posters': [['', DAY, 'What would five posters cost, 50 by 70, on matte paper?']],
  'Where do we put search?': [
    ['', 3 * DAY, 'Where do we put search? I have it in the corner now and never find it myself.'],
    ['Marek Dvorak', 3 * DAY - HOUR, 'At the top. People look there first.'],
    ['', 2 * DAY, 'It pushes everything else down.'],
    [
      'Marek Dvorak',
      2 * DAY - 3 * HOUR,
      'In the middle, then, and only when somebody asks for it.',
    ],
    ['', DAY, 'Tried it. It feels like a different app.'],
    ['Marek Dvorak', 8 * HOUR, 'So at the top again?'],
  ],
}

/** Everything that was written before a mail: what stands above, and mails that are in the list too. */
function before(mail: Mail): Message[] {
  const same = MAILS.filter(
    (one) => one.subject && one.subject === mail.subject && one.place !== 'drafts',
  )
  const start = Math.min(mail.at, ...same.map((one) => one.at))
  const me = { name: '', address: mail.account }
  const old = (EARLIER[mail.subject] ?? []).map(([who, minutes, text], n): Message => {
    const other = person(who || mail.who)
    return {
      ...blankMessage,
      id: number(mail, n + 1),
      messageId: `<${number(mail, n + 1)}@example.com>`,
      subject: mail.subject,
      from: who ? other : me,
      to: [who ? me : other],
      date: start - minutes * 60_000,
      mine: !who,
      text,
      snippet: text,
    }
  })
  const listed = same
    .filter((one) => one.id !== mail.id && one.at < mail.at)
    .toSorted((a, b) => a.at - b.at)
    .map(messageOf)
  const missing = mail.count - 1 - (mail.said?.length ?? 0)
  return missing > 0 ? [...old, ...listed].slice(-missing) : []
}

const NUDGE =
  'Hi {name},\n\njust checking in on this one. Did you get a chance to look at it?\n\nThanks!'

/** What is still open in it: they wait for you, nobody has answered you, or you wait. */
function taskOf(mail: Mail, last: Message): Task | null {
  const task = (kind: Task['kind'], until = 0): Task => ({
    kind,
    high: false,
    since: last.date,
    until,
    why: '',
  })
  if (mail.place === 'trash' || mail.place === 'spam' || mail.place === 'drafts') return null
  if (last.mine) {
    if (mail.waits) return mail.waits > 0 ? task('wait', mail.waits) : null
    const { follow } = settings.get()
    const old = !!follow && Date.now() - mail.at > follow * DAY * 60_000
    return mail.place === 'sent' && old && mail.count === 1 ? task('follow') : null
  }
  const asks = mail.kind === 'important' && !mail.done && last.verdict === 'ok'
  return asks && wants(mail.subject, last.text) ? task('answer') : null
}

const threads = new WeakMap<Mail, { thread: Thread; by: Settings }>()

function threadOf(mail: Mail): Thread {
  const known = threads.get(mail)
  if (known?.by === settings.get()) return known.thread
  const messages = [...before(mail), messageOf(mail), ...(mail.said ?? [])]
  const thread: Thread = {
    id: mail.id,
    accountId: 1,
    subject: mail.subject || 'No subject',
    starred: mail.starred,
    role:
      ({ spam: 'junk', snoozed: 'inbox', folder: 'archive' } as const)[mail.place as 'spam'] ??
      (mail.place as 'inbox'),
    folder: 0,
    snoozed: mail.until ?? 0,
    category: mail.kind,
    label: labelOf(mail),
    muted: !!mail.muted,
    task: taskOf(mail, messages.at(-1)!),
    nudge: NUDGE.replace('{name}', mail.who.split(' ')[0]!),
    messages,
  }
  threads.set(mail, { thread, by: settings.get() })
  return thread
}

/** A first version of an answer, as the AI would write it. */
const ANSWERS: Record<string, string> = {
  'Quick look before I put it live?':
    'Hi Ida,\n\nI clicked through it and nothing is missing. Three fields feel right.\n\nPut it live tomorrow, I’ll keep an eye on it.',
  'Do we still want tabs?':
    'Hi Marek,\n\nyes, I’ll bring the one without the toolbar, and the one with the big list in case we have ten minutes left.\n\nSee you on Thursday.',
  'Climbing on Tuesday?':
    'Hi Sofia,\n\n19:00 works. Please bring the spare shoes, mine are done.\n\nSee you there!',
  'A label for our honey jars':
    'Hi Theo,\n\nthat sounds lovely, and I like being paid in honey.\n\nCould you send me a photo of the jar from the front, the back and the top? Then I know how much room there is.',
  'Tea before I fly?': 'Hi Yuki,\n\nhow about Thursday at four? And please bring the umbrella.',
  'Agreement, ready for you':
    'Hi Lucia,\n\nsection 4 is fine with me. I’ll sign it tonight and send it back.\n\nThank you!',
}
const suggestFor = (mail: Mail) =>
  ANSWERS[mail.subject] ??
  `Hi ${mail.who.split(' ')[0]},\n\nthanks for writing. I’ll look at it today and get back to you tomorrow.`

/** What the AI says about the mails on this page. The real one reads them, this only has to look like it. */
const SHORT: Record<string, { sum: string[]; todo: string[] }> = {
  'Quick look before I put it live?': {
    sum: [
      'The signup form is down to three fields.',
      'Marek found one typo on his phone, it’s fixed.',
      'It goes live tomorrow morning unless you say something.',
    ],
    todo: ['Tell Ida if anything is missing, before tomorrow morning'],
  },
  'Do we still want tabs?': {
    sum: [
      'Two versions get shown on Thursday, and Marek sets up the room.',
      'Noah wants to see the one without the toolbar.',
      'If there’s time left, you also try the one with the big list.',
    ],
    todo: [
      'Bring the version without the toolbar on Thursday',
      'Have the big list ready, just in case',
    ],
  },
  'Climbing on Tuesday?': {
    sum: [
      'The new hall has a free evening on Tuesday at 19:00.',
      'Marek comes too, and Sofia can bring shoes.',
    ],
    todo: ['Say yes or no to Tuesday, 19:00', 'Tell Sofia if you need the spare shoes'],
  },
  'Pictures from the garden': {
    sum: [
      'Papa sent nine pictures of the garden and one of the cat.',
      'The beans are taller than he is.',
    ],
    todo: ['Come by before somebody eats the beans'],
  },
  'A label for our honey jars': {
    sum: [
      'Theo has forty hives outside Lyon and wants a label for the jars.',
      'He offers part of it in honey.',
    ],
    todo: ['Tell Theo if you want to draw it'],
  },
  'Agreement, ready for you': {
    sum: [
      'The agreement about twelve drawings is ready to sign.',
      'Section 4 says who keeps the source files.',
      'That’s the only part you still have to decide.',
    ],
    todo: ['Read section 4', 'Sign it and send it back to Lucia'],
  },
  'Four essays and a map': {
    sum: [
      'A lighthouse was moved twice, and nobody agrees on why.',
      'Old recipes never say how long, because everybody knew.',
      'There’s a map of every bench in one city.',
    ],
    todo: [],
  },
  'Your order 20418': {
    sum: [
      'One desk lamp and two bulbs leave the warehouse tomorrow.',
      'A tracking link comes then.',
    ],
    todo: [],
  },
  'Water off on Friday': {
    sum: ['There’s no water in the whole building on Friday, between 8 and 11.'],
    todo: ['Fill a bottle on Thursday evening'],
  },
  'Review is at three now': {
    sum: ['The review moved to 15:00, same room.', 'You’re second.'],
    todo: ['Answer the invitation'],
  },
}

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter((one) => one.length > 8)

const sumOf = (mail: Mail) =>
  SHORT[mail.subject]?.sum ??
  sentences(threadOf(mail).messages.at(-1)!.text || mail.text).slice(0, 3)
const todoOf = (mail: Mail) =>
  SHORT[mail.subject]?.todo ??
  sentences(mail.text)
    .filter((one) => /\?$|^(please|tell|send|bring|let me|call)\b/i.test(one))
    .slice(0, 3)

/** Who waits for an answer from you, and what for. A mail that isn’t safe never counts. */
const waitsForYou = () =>
  post
    .get()
    .all.filter(
      (mail) =>
        mail.place === 'inbox' &&
        verdictOf(mail).verdict === 'ok' &&
        threadOf(mail).task?.kind === 'answer',
    )
    .map((mail) => ({ mail, what: todoOf(mail)[0] ?? mail.subject }))

const bullets = (all: string[]) => all.map((one) => `- ${one}`).join('\n')
const many = (n: number, word = 'mail') => `${n === 1 ? 'One' : n} ${word}${n === 1 ? '' : 's'}`

function think(question: string, open: Mail | undefined): Omit<Said, 'id'> {
  const asks = (words: RegExp) => words.test(question.toLowerCase())
  const all = post.get().all.filter(({ place }) => place !== 'trash' && place !== 'spam')
  const inbox = all.filter(({ place }) => place === 'inbox')
  const show = (text: string, mails: Mail[], next: string[] = []) => ({
    text,
    mails: mails.slice(0, 5).map(({ id, subject }) => ({ id, says: subject })),
    next,
  })

  // It wrote something already, and that should be different.
  const last = talk.get().lines.findLast(({ reply }) => reply)?.reply
  const way = REWRITES.find(([, name]) => question.toLowerCase().includes(name.toLowerCase()))
  if (last && way) {
    const words = CHANGES[way[0]](last.words)
    return {
      text: `Here it is again:\n\n${words}`,
      reply: { ...last, words },
      next: WAYS.filter((one) => one !== way[1]),
    }
  }
  if (open && asks(/sum|short|about this|this mail|what does/))
    return { text: bullets(sumOf(open)), next: ['What do I have to do?', 'Write an answer'] }
  if (open && asks(/have to|to-?do|need to|my part/)) {
    const todo = todoOf(open)
    return {
      text: todo.length ? bullets(todo) : 'Nothing. You can put this one away.',
      next: ['Write an answer'],
    }
  }
  if (open && asks(/what else/)) {
    const others = all.filter((mail) => mail.who === open.who && mail.id !== open.id)
    return others.length
      ? show(`${many(others.length)} more from ${first(open)}, the newest first:`, others)
      : { text: `This is the only mail from ${first(open)}.` }
  }
  if (open && asks(/write|answer|reply|respond/)) {
    const words = suggestFor(open)
    return {
      text: `Here’s a first version for ${first(open)}:\n\n${words}`,
      reply: { to: open.id, words },
      next: WAYS,
    }
  }
  if (asks(/need|wait|today|urgent|important|first/)) {
    const mine = waitsForYou()
    if (!mine.length) return { text: 'Nothing waits for you right now.' }
    return {
      text: `${many(mine.length)} ${mine.length === 1 ? 'waits' : 'wait'} for you. The newest first:`,
      mails: mine.slice(0, 5).map(({ mail, what }) => ({ id: mail.id, says: what })),
      next: ['What came in this week?'],
    }
  }
  if (asks(/deliver|parcel|package|order|ship/)) {
    const some = all.filter((mail) => [1, 2].includes(labelOf(mail)))
    return some.length
      ? show(`${many(some.length)} about something on its way:`, some)
      : { text: 'Nothing is on its way.' }
  }
  if (asks(/newsletter|unsubscribe/)) {
    const some = all.filter(({ kind, left }) => kind === 'news' && !left)
    const who = [...new Set(some.map((mail) => mail.who))]
    return show(
      `You get newsletters from ${many(who.length, 'sender')}: ${who.join(', ')}. In **News** you can leave them with one click.`,
      some,
    )
  }
  if (asks(/week|came in|new|unread/)) {
    const week = inbox.filter(({ at }) => at > Date.now() - 7 * 86_400_000)
    const people = week.filter(({ kind }) => kind === 'important')
    const fresh = week.filter(({ unread }) => unread)
    return show(
      `${many(week.length)} came in this week, ${people.length} of them from people. ${fresh.length} are still unread. The newest from people:`,
      people,
    )
  }
  if (asks(/file|attach|photo|picture|pdf/)) {
    const some = all.filter(({ files }) => files.length)
    return show(`${many(some.length)} with files, the newest first:`, some)
  }
  const words = question
    .toLowerCase()
    .split(/[^\p{L}\d]+/u)
    .filter(
      (one) =>
        one.length > 3 &&
        !/^(what|when|where|which|about|with|from|have|does|tell|show|find|mail|mails)$/.test(one),
    )
  const found = all
    .map((mail) => {
      const text = `${mail.who} ${mail.subject} ${mail.text}`.toLowerCase()
      return { mail, hits: words.filter((word) => text.includes(word)).length }
    })
    .filter(({ hits }) => hits)
    .toSorted((a, b) => b.hits - a.hits || b.mail.at - a.mail.at)
    .map(({ mail }) => mail)
  if (!found.length) return { text: 'I didn’t find anything about that in your mail.' }
  const [best] = found
  return show(`**${best!.who}** wrote about that: ${sumOf(best!)[0]}`, found)
}

/** Stands in for the AI, so one sees how a changed text comes in. */
const CHANGES: Record<Rewrite, (text: string) => string> = {
  fix: (text) =>
    text
      .replace(/ {2,}/g, ' ')
      .replace(
        /(^|[.!?]\s+|\n)([a-zäöü])/g,
        (_, before: string, one: string) => before + one.toUpperCase(),
      )
      .replace(/\bi\b/g, 'I')
      .replace(/([\p{L}\d])$/u, '$1.'),
  short: (text) => {
    const lines = text.split(/\n+/).filter(Boolean)
    return lines.length > 2
      ? [lines[0], lines[1], lines.at(-1)].join('\n\n')
      : (text.match(/^[^.!?]*[.!?]/)?.[0] ?? text)
  },
  kind: (text) => `${text.replace(/\n*Thank you[^\n]*$/, '')}\n\nThank you, and have a lovely day!`,
  formal: (text) =>
    text
      .replace(/^Hi\b/, 'Dear')
      .replace(/\bI’m\b/g, 'I am')
      .replace(/\bI’ll\b/g, 'I will')
      .replace(/\b(it|that|there)’s\b/gi, '$1 is')
      .replace(/\bdon’t\b/g, 'do not')
      .replace(/\bcan’t\b/g, 'cannot')
      .replace(/!/g, '.'),
}

const WAYS = ['Shorter', 'Friendlier', 'More formal']
const later = <T>(ms: number, what: () => T) =>
  new Promise<T>((done) => setTimeout(() => done(what()), ms))

let ids = 0
let timer: ReturnType<typeof setTimeout> | undefined
let started = 0
const correct = (patch: Partial<Said>) => {
  const { lines } = talk.get()
  talk.save({ lines: [...lines.slice(0, -1), { ...lines.at(-1)!, ...patch }] })
}

function fits(mail: Mail, { text, tags }: Query) {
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

/** What was found stays, also when reading it means that it isn't unread any more. */
let found: { query: Query; account: string; ids: Set<string> } | undefined

function rows({ account, box, query, sort }: Where, all: Mail[]) {
  let mine = all.filter((mail) => account === 'All' || mail.account === account)
  if (!query)
    return arrange(
      mine.filter((mail) => isHere(mail, box)),
      box,
      sort,
    )
  mine = mine.filter(({ place }) => place !== 'trash' && place !== 'spam')
  if (found?.query !== query || found.account !== account)
    found = {
      query,
      account,
      ids: new Set(mine.filter((mail) => fits(mail, query)).map((mail) => mail.id)),
    }
  return arrange(
    mine.filter((mail) => found!.ids.has(mail.id)),
    '',
    sort,
  )
}

const saved = (files: Attachment[]) =>
  desk.say({
    text:
      files.length === 1
        ? `${files[0]!.name} is in Downloads`
        : `${files.length} files are in Downloads`,
    icon: 'check',
    label: 'Show',
  })
const LOGOS: Partial<Record<string, { src: string; tone: string }>> = logos

const people = [...new Set(MAILS.filter((m) => m.kind === 'important' && m.who).map((m) => m.who))]
  .filter((who) => who !== 'Vera Lang')
  .map(person)

export const made: Source = {
  live: false,
  latest: LATEST,
  rows,
  count: (account, box, all) =>
    waiting(
      all.filter((mail) => account === 'All' || mail.account === account),
      box,
    ),
  changed: () => {},
  peek: async (want, most = 3) => {
    const all = post.get().all.filter((mail) => fitsCustom(mail, want))
    return { total: all.length, mails: all.toSorted((a, b) => b.at - a.at).slice(0, most) }
  },
  newsletters: async (account) => {
    const all = new Map<string, Newsletter>()
    for (const mail of post.get().all) {
      if (mail.kind !== 'news' || ['trash', 'spam', 'sent', 'drafts'].includes(mail.place)) continue
      if (account !== 'All' && mail.account !== account) continue
      const one = all.get(mail.who) ?? {
        account: mail.account,
        who: mail.who,
        address: mail.from ?? addressAt(mail.who),
        site: siteOfMade(mail) ?? '',
        recent: 0,
        total: 0,
        last: 0,
        left: false,
      }
      all.set(mail.who, {
        ...one,
        recent: one.recent + 1,
        total: one.total + 1,
        last: Math.max(one.last, mail.at),
        left: one.left || !!mail.left,
      })
    }
    return [...all.values()].toSorted((a, b) => b.recent - a.recent || b.last - a.last)
  },
  async leave({ who }) {
    const some = post.get().all.filter((mail) => mail.who === who && mail.kind === 'news')
    desk.set(
      some.map(({ id }) => id),
      { left: Date.now() },
      `Unsubscribed from ${who}`,
    )
  },
  ready: () => undefined,
  thread: threadOf,
  verdict: verdictOf,
  task: (mail) => threadOf(mail).task,
  site: siteOfMade,
  address: (mail) => mail.from ?? addressAt(mail.who),
  others: (mail, all) =>
    all
      .filter(
        (one) =>
          one.who === mail.who &&
          one.subject !== mail.subject &&
          !one.from === !mail.from &&
          !['drafts', 'trash', 'spam'].includes(one.place),
      )
      .toSorted((a, b) => b.at - a.at)
      .filter((one, n, some) => some.findIndex(({ subject }) => subject === one.subject) === n)
      .slice(0, 3),
  waits: waitsForYou,
  people: () => people,
  find: (words) =>
    people.filter((one) => ` ${one.name.toLowerCase()} ${one.address}`.includes(` ${words}`)),
  draft: () => undefined,
  keep: () => {},
  drop: () => {},
  send: () => {},
  unsend: () => {},
  attach(file) {
    if (file.type.startsWith('image/')) added.set(file.name, URL.createObjectURL(file))
    return {
      name: file.name,
      path: `${file.name} ${file.size} ${file.lastModified}`,
      size: file.size,
    }
  },
  carried: () => ({}),
  suggest: (mail) => later(1200, () => suggestFor(mail)),
  brief: (mail, what) => later(1000, () => (what === 'sum' ? sumOf(mail) : todoOf(mail))),
  rewrite: (text, how) => later(900, () => CHANGES[how](text)),
  ask(text, about) {
    talk.save({
      busy: true,
      lines: [...talk.get().lines, { id: ++ids, mine: true, text }, { id: ++ids, text: '' }],
    })
    timer = setTimeout(() => {
      const answer = think(text, about)
      started = performance.now()
      correct(answer)
      timer = setTimeout(
        () => talk.save({ busy: false }),
        answer.text.split(/\s+/).length * BEAT + 300,
      )
    }, 1000)
  },
  stop() {
    clearTimeout(timer)
    const { text = '' } = talk.get().lines.at(-1) ?? {}
    // What one has seen so far stays.
    const seen = Math.floor((performance.now() - started) / BEAT)
    const words = text
      .split(/(?<=\s)/)
      .slice(0, seen)
      .join('')
      .trim()
    const open = (words.match(/\*\*/g)?.length ?? 0) % 2
    correct({ text: text ? `${words}${open ? '**' : ''}…` : 'Stopped.' })
    talk.save({ busy: false })
  },
  forget() {
    clearTimeout(timer)
    talk.save({ lines: [], busy: false })
  },
  inline: inlineOf,
  invite: inviteOf,
  answer: async () => {},
  calendar: () => desk.say({ text: 'Opens in your calendar', icon: 'calendar' }),
  shows: (file) => !!contentOf(file),
  file: contentOf,
  save: saved,
  openFile: (file) => desk.say({ text: `${file.name} opens in another app`, icon: 'window' }),
  picture: pictureOf,
  logo: (site) => LOGOS[site],
  async changelog() {
    // A website doesn't let another page read it, so the local server gets it (vite.config.ts).
    const answer = await fetch('/keni.app/changelog')
    if (!answer.ok) throw new Error(String(answer.status))
    return answer.text()
  },
  lookApps: async () => {},
  connectApp: async (id, on) => {
    await new Promise((done) => setTimeout(done, 400))
    aiApps.save({
      all: aiApps
        .get()
        .all.map((one) => (one.id === id ? { ...one, state: on ? 'yes' : 'no' } : one)),
    })
  },
  open: (address) => void window.open(address, '_blank', 'noopener'),
  own: (mail) => void window.open(`/?own=${mail.id}`, '_blank', 'width=860,height=780'),
  copy: (text) => void navigator.clipboard?.writeText(text).catch(() => {}),
}

post.save({ all: MAILS })
aiApps.save({
  all: [
    ['claude', 'Claude'],
    ['codex', 'Codex'],
    ['cursor', 'Cursor'],
  ].map(([id, name]) => ({ id: id!, name: name!, state: 'no', live: false })),
})
