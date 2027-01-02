import './list.css'
import {
  Component,
  createRef,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  useState,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { blankDraft, bodyHtml, forwardDraft, replyDraft } from '../src/shared/draft.ts'
import { eras } from '../src/shared/eras.ts'
import { textToHtml } from '../src/shared/escape.ts'
import { forwardNote, replyNote } from '../src/shared/notes.ts'
import type { Draft, Message } from '../src/shared/types.ts'
import { quotable } from '../src/web/html.ts'
import type { IconName } from '../src/web/icons.tsx'
import { Above } from './above.tsx'
import { Bar, Roll, Over } from './bar.tsx'
import { FootBlur } from './controls.tsx'
import { desk, opened, ui } from './desk.ts'
import { Sketch } from './drafts.tsx'
import { push } from './find-motion.ts'
import { Dots } from './dots.tsx'
import { deedOf, nameOfKey, ownerOfKey, type Deed } from './keymap.ts'
import {
  Answers,
  answersTo,
  Letter,
  whenSaid,
  type MenuKind,
  type Reader,
  type Short,
} from './letter.tsx'
import { hasLogo, Logo, logos as marks } from './logo.tsx'
import {
  goesTo,
  isSlim,
  play,
  reshape,
  shapeOf,
  stand,
  type Place,
  type Shape,
  type Way,
} from './list-motion.ts'
import { change, post, putAway, siteOf, type Mail } from './mails.ts'
import { atButton, Menu, type At, type Content } from './menu.tsx'
import {
  aiMenu,
  folderMenu,
  labelMenu,
  laterMenu,
  mailMenu,
  moveMenu,
  newLabelMenu,
  partMenu,
  whoMenu,
} from './menus.ts'
import { FADE, MOVE, still } from './motion.ts'
import { print } from './paper.ts'
import { written, writes } from './room.ts'
import { moveTo } from './rules.ts'
import { brief } from './prefs.tsx'
import { homeOf, senderOf, senders as mySenders, settings, type Settings } from './settings.ts'
import { Sign, type SignName } from './signs.tsx'
import { Newsletters } from './newsletters.tsx'
import { headOf, LETTERS, NEEDS, type Sort } from './sorting.ts'
import { source, useThinks } from './source.ts'
import { sweep } from './sweep.ts'
import { addressOf, person, sentBy, threadOf, verdictOf, wordsOf } from './threads.ts'
import { isEmpty, SUPPORT, TOPICS, Write, type How, type Writing } from './write.tsx'

/** What can be done with mails. The icon shows how the mail is now, so it changes when it is done. The
    ones that take a mail out of the list say so, and can be undone. */
const DOES = {
  read: { label: 'Mark as read', icon: 'mail', deed: 'unread', patch: { unread: false } },
  unread: { label: 'Mark as unread', icon: 'seen', deed: 'unread', patch: { unread: true } },
  star: { label: 'Star', icon: 'starred', deed: 'star', patch: { starred: true } },
  unstar: { label: 'Remove star', icon: 'unstar', deed: 'star', patch: { starred: false } },
  archive: {
    label: 'Archive',
    icon: 'archive',
    deed: 'archive',
    patch: { place: 'archive' },
    said: 'archived',
  },
  inbox: {
    label: 'Move to Inbox',
    icon: 'read',
    deed: 'archive',
    patch: { place: 'inbox' },
    said: 'moved to Inbox',
  },
  trash: {
    label: 'Trash',
    icon: 'trash',
    deed: 'trash',
    patch: { place: 'trash' },
    said: 'moved to Trash',
  },
} satisfies Record<
  string,
  { label: string; icon: SignName; deed: Deed; patch: Partial<Mail>; said?: string }
>
export type What = keyof typeof DOES

const isWhat = (what: string | undefined): what is What => !!what && what in DOES

/** What the bar at the bottom says for a moment: what was done, or something to know. */
export type Said = {
  text: string
  icon?: SignName
  /** The mails as they were. Then it is about them, and can be undone. */
  before?: Mail[]
  /** The one thing one can do about it. */
  label?: string
  run?: () => void
  /** Stays for so many milliseconds. */
  stay?: number
}

/** The three buttons on a mail. In Trash nothing can be thrown away again. */
const buttons = (mail: Mail): What[] => {
  const { unread, place } = mail
  if (place === 'drafts') return ['trash']
  if (place === 'sent') return ['archive', 'trash']
  const read = unread ? 'read' : 'unread'
  return place === 'trash' ? [read, 'inbox'] : [read, putAway([mail]), 'trash']
}

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat('en', { weekday: 'short' })
const month = new Intl.DateTimeFormat('en', { month: 'short' })

/** Only what the name of the day above doesn't say already. Without such a name it says a bit more. */
function time({ at, until, leaves }: Mail, day: string, headed: boolean) {
  if (leaves) return `Leaves ${whenSaid(leaves)}`
  if (until)
    return whenSaid(until)
      .replace(/ at /, ' ')
      .replace(/^./, (one) => one.toUpperCase())
  if (day === 'Today' || (headed && day === 'Yesterday')) return clock.format(at)
  if (day === 'Yesterday') return day
  const date = new Date(at)
  return day === 'This week' ? weekday.format(date) : `${date.getDate()} ${month.format(date)}`
}

const NONE: Record<string, string> = {
  'Needs you': 'Nothing waits for you',
  Drafts: 'Nothing half finished',
  Snoozed: 'Nothing sleeps here',
}
const EMPTY: Record<string, IconName> = {
  'Needs you': 'check-circle',
  Inbox: 'inbox',
  Important: 'flag',
  News: 'mail-letter',
  Notifications: 'bell',
  Other: 'grid',
  Sent: 'send',
  Drafts: 'pencil',
  Starred: 'star',
  Snoozed: 'clock',
  Archive: 'archive',
  Spam: 'octagon',
  Trash: 'trash',
}

const PLACES: Partial<Record<Mail['place'], string>> = {
  sent: 'Sent',
  drafts: 'Drafts',
  snoozed: 'Snoozed',
  archive: 'Archive',
}

/** How far down each mailbox was, for when you come back. */
const tops = new Map<string, number>()

/** The list next to an open mail is this wide. It can stand there from the first width on, and does so by
    itself from the second one, where the mail loses nothing. Narrower than the last one, every mail gets two
    lines. */
const SIDE = 320
const ROOM = 900
const PLENTY = 1150
const NARROW = 768

/** How much room the mails have: 0 is narrow, 3 is plenty. The AI and the mailboxes on the side count as soon as
    they come, not only once they are there. So everything goes to its new place in one movement. */
function useRoom(own: boolean) {
  const { asks } = ui.use()
  const { layout } = settings.use()
  const ai = useThinks()
  return useSyncExternalStore(onSize, () => {
    const side = layout === 'top' || own ? 0 : innerWidth > 820 ? 196 : 48
    const wide = innerWidth - 16 - side - (asks && ai && innerWidth > 860 ? 368 : 0)
    return wide >= PLENTY ? 3 : wide >= ROOM ? 2 : wide > NARROW ? 1 : 0
  })
}
const onSize = (run: () => void) => {
  addEventListener('resize', run)
  return () => removeEventListener('resize', run)
}
const BESIDE = 'keni beside'

type Asked = {
  kind: MenuKind
  ids: string[]
  at: At
  /** The one mail of a conversation that it is for. */
  message?: Message | undefined
  /** What the calendar picks a day for. */
  day?: 'snooze' | 'wait'
  away?: boolean
}

export function List(props: {
  mails: Mail[]
  /** The ones to show, the newest first. */
  rows: Mail[]
  box: string
  account: string
  sort: Sort
  /** Its mail is still on the way. */
  syncing: boolean
  /** The window only shows this one mail. */
  own?: string
  /** Another one means other mails: they come in from a side. */
  view: string
  way: Way
  /** What is searched for. */
  words?: string[]
  /** Goes up when somebody clicks the mailbox they are in: back to the list. */
  home: number
  /** Searches for all mails of somebody. */
  find: (who: string) => void
}) {
  const { mails, rows, box, view, words, sort } = props
  const decided = settings.use()
  const ai = useThinks()
  /** The one you are on, and the ones that are picked. */
  const [at, setAt] = useState<string>()
  const [picked, setPicked] = useState<string[]>([])
  const [said, setSaid] = useState<Said>()
  const [asked, setAsked] = useState<Asked>()
  /** The mail that is open, and from which side it came. */
  const [reading, setReading] = useState(props.own)
  /** What is being written, the last one while it folds up, and what waits to be finished. */
  const [writing, setWriting] = useState<Writing>()
  const [folding, setFolding] = useState<Writing>()
  const [kept, setKept] = useState<Record<string, Writing>>({})
  const [busy, setBusy] = useState<string>()
  const [sending, setSending] = useState<number>()
  /** What the AI has said about some mails. Without lines it still thinks. */
  const [shorts, setShorts] = useState<Record<string, Short>>({})
  const list = useRef<HTMLDivElement>(null)
  const room = useRef<HTMLDivElement>(null)
  /** Where picking a whole range starts. */
  const first = useRef<string>(undefined)
  // How everything is right now, for several changes in one go and for what is taken back a moment later.
  const now = useRef({ reading, writing })
  useLayoutEffect(() => {
    now.current = { reading, writing }
  })
  const edit = (how: (all: Mail[]) => Mail[]) => change(how(post.get().all))
  const fails = (error: Error) => setSaid({ text: error.message, icon: 'help', stay: 7000 })
  const patchAll = (which: (mail: Mail) => boolean, patch: Partial<Mail>) =>
    edit((all) => all.map((mail) => (which(mail) ? { ...mail, ...patch } : mail)))

  /** What stands in the mail that is being written, letter by letter. */
  const pen = useRef<Draft>(undefined)
  /** What was written is in Drafts from then on, and an answer also stays with the mail it is for. */
  const put = (mine: Writing) => {
    const id = mine.draftOf ?? `d${mine.draft.id}`
    const was = post.get().all.find((mail) => mail.id === id)
    const next = { ...fromDraft(mine.draft), ...(mine.mail && { answers: mine.mail }) }
    source.keep(mine.draft)
    setKept((all) => ({ ...all, [id]: { ...mine, draftOf: id } }))
    // Only looking at it doesn't make it newer.
    if (
      was?.text === next.text &&
      was?.subject === next.subject &&
      was?.who === next.who &&
      was?.files.join() === next.files?.join()
    )
      return
    const mail: Mail = { ...(was ?? blankMail), ...next, id, at: Date.now() }
    edit((all) => (was ? all.map((one) => (one.id === id ? mail : one)) : [mail, ...all]))
  }
  /** Goes on with something. If another mail is being written, that one waits in Drafts. */
  const take = (mine: Writing) => {
    const other = now.current.writing
    if (other && pen.current && other.draft.id !== mine.draft.id && !isEmpty(pen.current))
      put({ ...other, draft: pen.current })
    setWriting(mine)
  }
  /** Puts the pen down. */
  const rest = () => {
    const draft = pen.current
    if (!writing || !draft) return
    const mine = { ...writing, draft }
    setFolding(mine)
    setWriting(undefined)
    if (isEmpty(draft)) {
      source.drop(draft)
      return edit((all) => all.filter((mail) => mail.id !== mine.draftOf))
    }
    put(mine)
    const id = mine.draftOf ?? `d${draft.id}`
    setSaid({
      text: 'Draft saved',
      icon: 'check',
      label: 'Open',
      run: () => take({ ...mine, draftOf: id }),
    })
  }
  const drop = (draft: Draft) => {
    const mine = { ...writing!, draft }
    const was = mails.find((mail) => mail.id === mine.draftOf)
    setFolding(mine)
    setWriting(undefined)
    if (was) edit((all) => all.filter((mail) => mail.id !== was.id))
    source.drop(draft)
    if (isEmpty(draft)) return
    setSaid({
      text: 'Draft deleted',
      icon: 'trash',
      label: 'Undo',
      run: () => {
        if (was) edit((all) => [was, ...all])
        source.keep(draft)
        take(mine)
      },
    })
  }
  const close = () => {
    rest()
    if (props.own) window.close()
    else setReading(undefined)
  }

  const [last, setLast] = useState(view)
  const [home, setHome] = useState(props.home)
  if (home !== props.home) {
    setHome(props.home)
    setReading(undefined)
  }
  if (last !== view) {
    setReading(undefined)
    setLast(view)
    setAt(undefined)
    setPicked([])
  }

  useEffect(() => source.editing?.(writing?.draft.id ?? ''), [writing?.draft.id])

  // Somebody went to another mailbox in the middle of a sentence.
  const stayed = useRef(`${view} ${props.home}`)
  useLayoutEffect(() => {
    if (stayed.current !== `${view} ${props.home}`) rest()
    stayed.current = `${view} ${props.home}`
  }, [view, props.home])

  // The list can stand next to an open mail: for as long as the mouse is at the edge, or always.
  const [chosen, setChosen] = useState(() => localStorage.getItem(BESIDE))
  const [near, setNear] = useState(false)
  const free = useRoom(!!props.own)
  const beside = chosen ? chosen === 'open' : free === 3
  const edge = useRef<ReturnType<typeof setTimeout>>(undefined)
  const docked = !!reading && beside && free >= 2
  const side = docked || (!!reading && near)
  // A mail that was closed is still there for a moment, while it fades off the list.
  const shut = useRef<Closed>(undefined)
  const [leaves, setLeaves] = useState<{ reading: string | undefined; view: string; it?: Closed }>({
    reading,
    view,
  })
  if (leaves.reading !== reading || leaves.view !== view) {
    const it = !reading && leaves.view === view && !still() ? shut.current : undefined
    setLeaves({ reading, view, ...(it && { it }) })
  }
  const leaving = reading ? undefined : leaves.it
  useEffect(() => {
    if (!leaving) return
    const done = setTimeout(
      () => setLeaves(({ reading, view }) => ({ reading, view })),
      MOVE.duration,
    )
    return () => clearTimeout(done)
  }, [leaving])
  // Whoever stands next to the mails wants to know which one is open.
  useLayoutEffect(() => opened.save({ id: reading }), [reading])
  // The mail and what belongs to it glide over when the list takes its place next to them, or gives it back.
  const stood = useRef({ reading, docked })
  useLayoutEffect(() => {
    const was = stood.current
    stood.current = { reading, docked }
    if (still() || !reading || was.docked === docked) return
    const moved = (docked ? -SIDE : SIDE) / 2
    if (was.reading !== reading) {
      // A mail opens and what was written there folds up. It does that where it stood, not in its new middle.
      room
        .current!.querySelector('.write[inert]')
        ?.animate({ translate: [`${moved}px 0`, `${moved}px 0`] }, { ...MOVE, composite: 'add' })
      return
    }
    for (const one of room.current!.querySelectorAll('.letter-sheet, .bar, .write')) {
      // It may still be on its way from the last time.
      const now = getComputedStyle(one)
      const [x = 0, y = 0] = now.translate.split(' ').map(Number.parseFloat)
      const moves = new DOMMatrix(now.transform).m41
      for (const run of one.getAnimations()) if (run.id === 'beside') run.cancel()
      // The bar sinks out by its `translate`. While a script moves that, it can't, and would be gone at once.
      one.animate(
        one.matches('.bar')
          ? { transform: [`translateX(${moved + moves}px)`, 'translateX(0)'] }
          : { translate: [`${moved + (x || 0)}px ${y || 0}px`, '0 0'] },
        { ...MOVE, id: 'beside' },
      )
    }
  }, [reading, docked])
  /** How much room the writing takes. What the bar says goes up with the box that opens below it. */
  const tall = (px: number) => {
    const it = room.current!
    const was = written()
    const bar = it.querySelector('.bar:not([data-gone])')
    const from = bar?.getBoundingClientRect().top ?? 0
    writes(px)
    if (!bar || !!was === !!px || still()) return
    bar.animate({ translate: [`0 ${from - bar.getBoundingClientRect().top}px`, '0 0'] }, MOVE)
  }
  useLayoutEffect(() => () => void writes(0), [])
  const toggleBeside = () => {
    const next = beside ? 'hover' : 'open'
    localStorage.setItem(BESIDE, next)
    setChosen(next)
    setNear(false)
  }
  const later = (on: boolean, wait = on ? 70 : 120) => {
    clearTimeout(edge.current)
    goes.current = !on
    edge.current = setTimeout(() => setNear(on), wait)
  }
  /** It was let go and only waits a moment. */
  const goes = useRef(false)
  const mouse = useRef({ x: 0, y: 0, at: 0 })
  /** The list comes as soon as the mouse is on its way to the edge, not only once it is there. */
  const reach = (e: PointerEvent<HTMLDivElement>) => {
    const { x, y, at } = mouse.current
    mouse.current = { x: e.clientX, y: e.clientY, at: e.timeStamp }
    if (!reading || docked || e.buttons || e.pointerType === 'touch') return
    const box = e.currentTarget.getBoundingClientRect()
    if (near) {
      // The mouse turned around before the list was below it, so it never left the list.
      if (e.clientX - box.left > SIDE && !goes.current) later(false)
      return
    }
    // The way back to all mails is up there, and the list would lie down on it.
    if (e.clientY - box.top < 48 || (e.target as Element).closest('.write')) return
    const far = e.clientX - box.left
    const [dx, dy] = [e.clientX - x, e.clientY - y]
    const arrives = far + (dx / Math.max(1, e.timeStamp - at)) * 120 < 0
    if (far > 48 && !(far < 200 && arrives && -dx > Math.abs(dy))) return
    clearTimeout(edge.current)
    goes.current = false
    setNear(true)
  }
  /** Who was too fast and is already past the edge gets the list too, and has a moment to come back to it. */
  const leave = (e: PointerEvent<HTMLDivElement>) => {
    if (!reading || docked) return
    const past = e.clientX <= e.currentTarget.getBoundingClientRect().left + 16
    if (past && !e.buttons) setNear(true)
    later(false, past ? 900 : 120)
  }

  const days = useMemo(() => {
    const era = eras(1)
    const out: { name: string; mails: Mail[] }[] = []
    for (const mail of rows) {
      const name = words ? `${rows.length} found` : headOf(mail, box, sort, era)
      if (out.at(-1)?.name !== name) out.push({ name, mails: [] })
      out.at(-1)!.mails.push(mail)
    }
    return out
  }, [rows, words, box, sort])
  // More of them below the last one: nothing that is there moves, so nobody has to look where it stands.
  const were = useRef(rows)
  const { current: past } = were
  const grows =
    rows.length > past.length && past.length > 0 && rows[past.length - 1] === past.at(-1)
  useLayoutEffect(() => {
    were.current = rows
  })
  const headed = !!words || box === NEEDS || decided.headings
  const layout = useMemo(() => ({ days, headed }), [days, headed])
  const { preview, senders, attached, logos } = decided
  const { here: marked } = marks.use()
  const shows = useMemo(
    () => ({ preview, senders, attached, logos }),
    // Another one comes in later, and then every mail looks again.
    [preview, senders, attached, logos, marked],
  )
  const era = useMemo(() => eras(1), [rows])

  const set = (ids: string[], patch: Partial<Mail>, text?: string) => {
    if (!ids.length) return
    // Only what takes a mail somewhere else closes it.
    const moves = patch.place !== undefined
    if (text) {
      const before = mails.filter((mail) => ids.includes(mail.id))
      // The same once more while the bar still says it: then all of it can be undone, every mail once.
      setSaid((last) => {
        const same = (last?.text === text && last.before) || []
        const more = before.filter((mail) => !same.some((one) => one.id === mail.id))
        return { text, before: [...same, ...more] }
      })
      setPicked([])
      if (moves && reading && ids.includes(reading)) close()
      // The next one that stays is the one you are on then.
      if (moves && at && ids.includes(at)) {
        const nth = rows.findIndex((mail) => mail.id === at)
        const stays = (mail: Mail) => !ids.includes(mail.id)
        setAt((rows.slice(nth).find(stays) ?? rows.slice(0, nth).findLast(stays))?.id)
      }
    }
    patchAll((mail) => ids.includes(mail.id), patch)
  }
  const act = (what: What, ids: string[]) => {
    const does: { patch: Partial<Mail>; said?: string } = DOES[what]
    set(ids, does.said ? { ...does.patch, until: undefined } : does.patch, does.said)
    // Open, it would be read again at once.
    if (what === 'unread' && reading && ids.includes(reading)) close()
  }
  const undo = () => {
    if (said?.before) {
      const before = new Map(said.before.map((mail) => [mail.id, mail]))
      edit((all) => {
        const here = new Set(all.map(({ id }) => id))
        return [
          ...all.map((mail) => before.get(mail.id) ?? mail),
          ...said.before!.filter(({ id }) => !here.has(id)),
        ]
      })
    } else if (said?.label === 'Undo') said.run?.()
    else return
    setSaid(undefined)
  }

  const open = (id: string) => {
    // A real one is fetched first. That only takes a few milliseconds.
    const wait = source.ready(id)
    if (wait) return void wait.then((here) => here && desk.open(id), fails)
    const mail = post.get().all.find((one) => one.id === id)
    if (!mail) return
    // One that you haven't finished opens where you write.
    if (mail.place === 'drafts') {
      if (writing?.draftOf === id) return
      close()
      setAt(id)
      return take(writingOf(mail))
    }
    if (reading === id) return
    rest()
    setReading(id)
    setPicked([])
    setAt(id)
    first.current = id
    if (mail.unread) act('read', [id])
  }
  const step = (by: 1 | -1) => {
    const nth = rows.findIndex((mail) => mail.id === reading)
    const next = nth < 0 ? undefined : rows[nth + by]
    if (next) open(next.id)
  }
  const pick = (id: string, range = false) => {
    // The one it starts from can be in another mailbox by now.
    const from = rows.findIndex((mail) => mail.id === first.current)
    if (range && from >= 0) {
      const to = rows.findIndex((mail) => mail.id === id)
      const between = rows.slice(Math.min(from, to), Math.max(from, to) + 1)
      return setPicked([...new Set([...picked, ...between.map((mail) => mail.id)])])
    }
    first.current = id
    setPicked(picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id])
  }

  const mail = mails.find((one) => one.id === reading)
  const thread = mail && threadOf(mail)
  /** An answer to this mail that isn't finished. */
  const half =
    mail && mails.find((one) => one.place === 'drafts' && one.answers === (mail.thread ?? mail.id))

  /** A mail to write, filled in like the app does it: who gets it, what it answers, what to know first. */
  const prepare = (
    how: How,
    message?: Message,
    to = '',
    of = mail ?? mails.find((one) => one.id === writing?.mail),
  ): Writing => {
    const thread = of && threadOf(of)
    const me = meAs(of?.account ?? (props.account === 'All' ? '' : props.account))
    const from = fromOf(me.email, props.account)
    if (how === 'new' || !thread || !of)
      return {
        how: 'new',
        draft: blankDraft(me, { from, ...(to && { to: [{ name: '', address: to }] }) }),
      }
    const about = message ?? thread.messages.at(-1)!
    const carried = { ...quotable(about, source.carried(about)), date: whenSaid(about.date) }
    if (how === 'forward') {
      const text = forwardNote(about)
      return {
        how,
        mail: of.id,
        draft: { ...forwardDraft(me, about, carried), from },
        note: text ? { text, other: '' } : null,
      }
    }
    const answer = replyDraft(me, thread, about, how === 'all', carried)
    const draft = { ...answer, from: answer.from ?? from }
    return {
      how: how === 'nudge' ? 'reply' : how,
      mail: of.id,
      draft:
        how === 'nudge'
          ? { ...draft, html: bodyHtml(textToHtml(thread.nudge), me.signature) }
          : draft,
      note:
        about.verdict !== 'ok' && about.why[0]
          ? { text: `Be careful. ${about.why[0]}`, other: '' }
          : replyNote(about),
    }
  }
  const write = (how: How, message?: Message, to?: string) => {
    if (!decided.owners.length) return ui.save({ panel: { name: 'add', why: 'new' } })
    if (writing) return void document.querySelector<HTMLElement>('.write-text')?.focus()
    const waits = half && !message && !to && how !== 'forward' && how !== 'new'
    take(waits ? writingOf(half) : prepare(how, message, to))
  }
  /** What stands in Drafts, as one can go on with it. */
  const writingOf = (mail: Mail): Writing => ({
    ...(kept[mail.id] ?? {
      how: mail.answers ? 'reply' : 'new',
      ...(mail.answers && { mail: mail.answers }),
    }),
    draft: source.draft(mail) ?? kept[mail.id]?.draft ?? toDraft(mail),
    draftOf: mail.id,
  })
  /** A question about the app itself. */
  const support = () => {
    if (!decided.owners.length) return ui.save({ panel: { name: 'add', why: 'support' } })
    const me = meAs(props.account === 'All' ? '' : props.account)
    const from = fromOf(me.email, props.account)
    const draft = blankDraft(
      { ...me, signature: '' },
      { from, to: [SUPPORT], subject: TOPICS[0][2] },
    )
    take({ how: 'support', draft })
  }
  /** Opens an answer to any mail with these words in it. */
  const answer = (id: string, text: string) => {
    const wait = source.ready(id)
    if (wait) return void wait.then((here) => here && desk.answer(id, text), fails)
    const to = post.get().all.find((one) => one.id === id)
    if (!to) return
    const ready = prepare('reply', undefined, '', to)
    const html = bodyHtml(textToHtml(text), meAs(to.account).signature)
    setReading(id)
    take({ ...ready, draft: { ...ready.draft, html }, ai: true })
  }
  /** Asks the AI what is in the open mail, or what one has to do. */
  const short = (kind?: Short['kind']) => {
    if (!mail) return
    const { id } = mail
    if (!kind)
      return setShorts((all) =>
        Object.fromEntries(Object.entries(all).filter(([one]) => one !== id)),
      )
    setShorts((all) => ({ ...all, [id]: { kind } }))
    source.brief(mail, kind).then(
      (lines) =>
        setShorts((all) => (all[id]?.kind === kind ? { ...all, [id]: { kind, lines } } : all)),
      (error: Error) => {
        short()
        fails(error)
      },
    )
  }
  const suggest = () => {
    if (!mail || busy || writing) return
    setBusy(mail.id)
    const ready = prepare('reply')
    const then = (words: string) => {
      const html = bodyHtml(textToHtml(words), meAs(mail.account).signature)
      const answer: Writing = { ...ready, draft: { ...ready.draft, html }, ai: true }
      setBusy(undefined)
      // Somebody who went on reading isn't pulled back.
      if (now.current.reading === mail.id && !now.current.writing) return take(answer)
      put(answer)
      setSaid({
        text: `Your reply to ${mail.who.split(' ')[0]} is ready`,
        icon: 'ask',
        label: 'Open',
        run: () => {
          setReading(mail.id)
          take(answer)
        },
      })
    }
    source.suggest(mail).then(then, (error: Error) => {
      setBusy(undefined)
      fails(error)
    })
  }

  /** It is gone for you at once. For a moment it can still be taken back. */
  const send = (mine: Writing, leaves = 0) => {
    const { draft } = mine
    const message = sentBy(draft, leaves)
    const answers = mine.how === 'forward' ? undefined : mine.mail
    const was = answers ? mails.find((one) => one.id === answers) : undefined
    const half = mails.find((one) => one.id === mine.draftOf)
    const sent: Mail = {
      ...blankMail,
      id: `m${message.id}`,
      ...fromDraft(draft),
      at: message.date,
      place: 'sent',
    }
    const open = writing?.draft.id === draft.id
    if (open) {
      setFolding(mine)
      setWriting(undefined)
    }
    edit((all) => {
      const others = all.filter((one) => one.id !== half?.id)
      // The engine puts a real one where it belongs.
      if (source.live) return others
      if (!was) return [sent, ...others]
      const said = [...(was.said ?? []), message]
      return others.map((one) =>
        one.id === was.id ? { ...one, count: one.count + 1, waits: undefined, said } : one,
      )
    })
    const stay = decided.undo * 1000
    source.send(draft, leaves || Date.now() + stay, message)
    if (!leaves && stay) {
      setSending(message.id)
      setTimeout(() => setSending((one) => (one === message.id ? undefined : one)), stay)
    }
    // Whoever has more than one address wants to see that it was the right one.
    const by = draft.from?.address
    const from = by && (mine.how === 'support' || mySenders().length > 1) ? ` from ${by}` : ''
    const text =
      mine.how === 'support'
        ? `Sent to support${from}`
        : leaves
          ? `Leaves ${whenSaid(leaves)}`
          : stay
            ? `Sending${from}`
            : `Sent${from}`
    // Gmail throws away what comes back to where it was sent from, and somebody who tries out a new address waits for it.
    const home = by ? homeOf(by) : undefined
    const comesBack =
      home?.provider === 'gmail' &&
      home.address === by &&
      [...draft.to, ...draft.cc, ...draft.bcc].some(
        ({ address }) => address.toLowerCase() !== by && homeOf(address.toLowerCase()) === home,
      )
    const explain = () =>
      setSaid({
        text: 'This one is only in Sent. Gmail hides mail you send to yourself',
        icon: 'help',
        stay: 12_000,
      })
    const later = comesBack && !leaves ? setTimeout(explain, stay + 400) : undefined
    if (!leaves && !stay) return setSaid({ text, icon: 'check' })
    setSaid({
      text,
      icon: leaves ? 'schedule' : 'new',
      stay: leaves ? 6000 : stay,
      label: 'Undo',
      run: () => {
        clearTimeout(later)
        setSending(undefined)
        source.unsend(draft)
        edit((all) => {
          const others = all.filter((one) => one.id !== sent.id && one.id !== half?.id)
          const back = was ? others.map((one) => (one.id === was.id ? was : one)) : others
          return half ? [half, ...back] : back
        })
        // One that went out right from Drafts is just there again.
        if (!open) return
        if (mine.mail) setReading(mine.mail)
        take(mine)
      },
    })
  }
  const menuOf = (kind: MenuKind, button: Element, message?: Message) => {
    if (!reading) return
    if (asked && !asked.away && asked.kind === kind && asked.message?.id === message?.id)
      return setAsked({ ...asked, away: true })
    setAsked({ kind, ids: [reading], at: atButton(button), message })
  }
  const copy = (text: string) => {
    source.copy(text)
  }
  const does: Reader = {
    back: () => close(),
    step,
    act: (what) => act(what, [reading!]),
    menu: menuOf,
    write,
    suggest,
    set: (patch, text) => set([reading!], patch, text),
    setAll: (patch, text) => {
      const from = addressOf(mail!)
      patchAll((one) => addressOf(one) === from, patch)
      if (text) setSaid({ text, icon: 'check' })
    },
    say: setSaid,
    find: props.find,
    open,
    short,
  }

  const find = (e: MouseEvent) => (e.target as Element).closest<HTMLElement>('.mail')?.dataset.id
  const click = (e: MouseEvent) => {
    const id = find(e)
    if (!id) return
    const what = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do
    if (isWhat(what)) act(what, [id])
    else if (what === 'send') {
      const go = () => {
        const mine = post.get().all.find((one) => one.id === id)
        if (mine) send(writingOf(mine))
      }
      const wait = source.ready(id)
      if (wait) wait.then((here) => here && go(), fails)
      else go()
    } else if (what === 'pick' || e.ctrlKey || e.metaKey || e.shiftKey) pick(id, e.shiftKey)
    else open(id)
  }
  const fly = (e: PointerEvent) => {
    if (e.button || e.pointerType === 'touch' || e.shiftKey || !find(e)) return
    sweep(e.nativeEvent, {
      list: list.current!,
      ids: rows.map((mail) => mail.id),
      picked,
      show: (ids, last) => {
        setPicked(ids)
        first.current = last
      },
    })
  }
  const ask = (e: MouseEvent) => {
    e.preventDefault()
    const id = find(e) ?? at
    if (!id) return
    // From the keyboard there is no mouse to open it at.
    const row = list.current!.querySelector(`[data-id="${id}"]`)!.getBoundingClientRect()
    const mouse = find(e) !== undefined
    setAsked({
      kind: 'mail',
      ids: picked.includes(id) ? picked : [id],
      at: mouse
        ? { left: e.clientX, top: e.clientY }
        : { left: row.left + 28, top: row.bottom + 2 },
    })
  }

  /** What stands in the menu that is open. */
  const contentOf = ({ kind, ids, message, at, day }: Asked): Content => {
    if (kind === 'mail' || !mail || !thread)
      return mailMenu({
        mails: mails.filter((one) => ids.includes(one.id)),
        act: (what) => act(what, ids),
        set: (patch, text) => set(ids, patch, text),
      })
    const snooze = (until: number) =>
      set(ids, { place: 'snoozed', until }, `comes back ${whenSaid(until)}`)
    const wait = (until: number) => {
      set(ids, { waits: until })
      setSaid({ text: `Comes back ${whenSaid(until)} if nobody answers`, icon: 'snoozed' })
    }
    const other = (day: 'snooze' | 'wait') => () =>
      setAsked({ kind: 'day', ids, at: { ...at }, day })
    if (kind === 'day')
      return {
        title: day === 'wait' ? 'Wait until' : 'Snooze until',
        back: () => setAsked({ kind: day!, ids, at: { ...at } }),
        days: day === 'wait' ? wait : snooze,
        sheet: [],
      }
    if (kind === 'snooze')
      return laterMenu({
        title: 'Snooze until',
        pick: snooze,
        other: other('snooze'),
        ...(mail.until && {
          stop: {
            label: 'Bring it back now',
            icon: 'undo',
            run: () => set(ids, { place: 'inbox', until: undefined }, 'moved to Inbox'),
          },
        }),
      })
    if (kind === 'wait')
      return laterMenu({
        title: 'Show it again if nobody answers',
        pick: wait,
        other: other('wait'),
        ...(thread.task?.kind === 'wait' && {
          stop: { label: 'Don’t wait', icon: 'close', run: () => set(ids, { waits: -1 }) },
        }),
      })
    const instead = (kind: MenuKind) => () => setAsked({ kind, ids, at: { ...at } })
    if (kind === 'move')
      return moveMenu({
        mail,
        set: (patch, text) => set(ids, patch, text),
        folder: instead('folder'),
      })
    if (kind === 'folder')
      return folderMenu((name) => set(ids, moveTo(name), `moved to ${name}`), instead('move'))
    if (kind === 'label')
      return labelMenu({
        now: thread.label,
        pick: (label) => set(ids, { label }),
        add: instead('new-label'),
      })
    if (kind === 'new-label') return newLabelMenu((label) => set(ids, { label }), instead('label'))
    if (kind === 'ai')
      return aiMenu({
        answers: !thread.messages.at(-1)!.mine && !thread.messages.at(-1)!.unsubscribe,
        write: suggest,
        sum: () => short('sum'),
        todo: () => short('todo'),
      })
    const one = message ?? thread.messages.at(-1)!
    const sender = {
      who: one.mine ? person(mail) : one.from,
      kind: mail.kind,
      sort: (kind: Mail['kind'], name: string) =>
        does.setAll({ kind }, `Mail from ${mail.who} goes to ${name} from now on`),
      block: () => {
        does.setAll({ place: 'spam' }, `${mail.who} is blocked`)
        const { blocked } = settings.get()
        settings.save({ blocked: [...new Set([...blocked, one.from.address])] })
        close()
      },
      copy: () => copy(one.from.address),
    }
    if (kind === 'who')
      return whoMenu({
        ...sender,
        write: () => write('new', undefined, sender.who.address),
        find: () => props.find(mail.who),
      })
    return partMenu({
      ...sender,
      message: one,
      muted: thread.muted,
      several: thread.messages.length > 1,
      off: thread.role === 'junk' || thread.role === 'trash',
      write: (how) => write(how, one),
      unread: () => act('unread', ids),
      mute: () => set(ids, { muted: !thread.muted }, thread.muted ? 'unmuted' : 'muted'),
      spam: () => set(ids, { place: 'spam' }, 'moved to Spam'),
      print: (single) => void print(thread, single ? one : undefined),
      window: () => source.own(mail),
    })
  }

  type Can = Partial<Record<Deed, () => void>>
  /** What the keys do while a mail is open. */
  const inMail = (): Can => {
    if (!mail || !thread) return {}
    const ask = (kind: MenuKind) => {
      const it = document.querySelector(`:is(.letter:not([inert]), .bar) [data-menu="${kind}"]`)
      if (it) menuOf(kind, it)
    }
    const ids = [mail.id]
    return {
      undo,
      next: () => step(1),
      last: () => step(-1),
      write: () => write('new'),
      reply: () => write('reply'),
      everyone: () => write(answersTo(thread).several ? 'all' : 'reply'),
      forward: () => write('forward'),
      suggest: () => ai && !thread.messages.at(-1)!.mine && suggest(),
      archive: () => act(putAway([mail]), ids),
      trash: () => act('trash', ids),
      star: () => act(mail.starred ? 'unstar' : 'star', ids),
      move: () => ask('move'),
      label: () => ask('label'),
      snooze: () => ask('snooze'),
      wait: () => ask('wait'),
      done: () => thread.task && does.set({ done: true, waits: -1 }, 'done'),
      beside: toggleBeside,
      window: () => source.own(mail),
      print: () => void print(thread),
      ...(mail.place !== 'sent' && {
        unread: () => act('unread', ids),
        mute: () => does.set({ muted: !thread.muted }, thread.muted ? 'unmuted' : 'muted'),
        spam: () => does.set({ place: 'spam' }, 'moved to Spam'),
      }),
    }
  }
  /** The one you are on in the list. With the mouse on a mail, it is that one. */
  const onNow = () => {
    const it = list.current!
    const under = it.querySelector<HTMLElement>('.mail:hover')?.dataset.id
    return it.dataset.keys === undefined ? (under ?? at) : at
  }
  /** What the keys do in the list, with the one you are on or all that are picked. */
  const inList = (): Can => {
    const now = onNow()
    const ids = picked.length ? picked : now ? [now] : []
    const some = mails.filter((mail) => ids.includes(mail.id))
    return {
      undo,
      write: () => write('new'),
      all: () => setPicked(rows.map((mail) => mail.id)),
      ...(ids.length && {
        pick: () => pick(now ?? ids[0]!),
        trash: () => act('trash', ids),
        star: () => act(some.every((mail) => mail.starred) ? 'unstar' : 'star', ids),
        unread: () => act(some.some((mail) => mail.unread) ? 'read' : 'unread', ids),
        ...(some.every((mail) => mail.place !== 'drafts') && {
          archive: () => act(putAway(some), ids),
        }),
      }),
    }
  }

  const press = (e: KeyboardEvent) => {
    const target = e.target instanceof Element ? e.target : document.body
    const { panel, finder } = ui.get()
    if (
      target.closest('input, textarea, .write') ||
      asked ||
      panel ||
      finder ||
      ui.get().welcome ||
      document.querySelector('.menu:not([inert]), .viewer')
    )
      return
    const run = (does: (() => void) | undefined) => {
      if (!does) return
      e.preventDefault()
      does()
    }
    const key = nameOfKey(e)
    const deed = deedOf(e)
    if (key === 'Ctrl Z') return run(undo)
    const button = !!target.closest('button')
    // An open mail scrolls with the arrows, like any page.
    if (reading) {
      if (key === 'Esc') run(close)
      else if (key === 'Delete') run(inMail().trash)
      else if (deed) run(inMail()[deed])
      return
    }
    const now = onNow()
    // Drafts lie next to each other, so there one can go in all four directions.
    const sheets = box === 'Drafts' && !words ? list.current!.querySelectorAll('.sketch') : []
    const line = sheets[0]?.getBoundingClientRect().top
    const wide = Array.from(sheets).filter((one) => one.getBoundingClientRect().top === line).length
    // Together with Shift, everything on the way gets picked.
    const plain = key.replace(/^Shift /, '')
    const goes = deed ?? ownerOfKey(plain)
    const by =
      { '↓': wide || 1, '↑': -(wide || 1), ...(wide && { '→': 1, '←': -1 }) }[plain] ??
      (goes === 'next' ? 1 : goes === 'last' ? -1 : 0)
    if (by) {
      e.preventDefault()
      const nth = rows.findIndex((mail) => mail.id === now)
      const next = rows[nth < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, nth + by))]
      if (!next) return
      list.current!.dataset.keys = ''
      setAt(next.id)
      if (e.shiftKey) {
        setPicked([...new Set([...picked, ...(now ? [now] : []), next.id])])
      } else first.current = next.id
    } else if (key === 'Esc') {
      if (picked.length) setPicked([])
      else setAt(undefined)
    } else if ((key === 'Enter' || key === 'Space') && !button && (now ?? picked[0])) {
      const id = now ?? picked[0]!
      run(() => (key === 'Space' ? pick(id) : open(id)))
    } else if (key === 'Delete' || key === 'Backspace') run(inList().trash)
    else if (deed) run(inList()[deed])
  }
  const pressed = useRef(press)
  useLayoutEffect(() => {
    pressed.current = press
  })
  useEffect(() => {
    const down = (e: KeyboardEvent) => pressed.current(e)
    addEventListener('keydown', down)
    return () => removeEventListener('keydown', down)
  }, [])

  // What the others may ask for.
  useLayoutEffect(() => {
    const here = () => {
      const ids = reading ? [reading] : picked.length ? picked : at ? [at] : []
      return mails.filter(({ id }) => ids.includes(id))
    }
    Object.assign(desk, {
      say: setSaid,
      all: () => post.get().all,
      write: (how: 'new' | 'support') => (how === 'new' ? write('new') : support()),
      toggleWrite: () => (writing ? rest() : write('new')),
      reading: () => mail,
      mails: here,
      open,
      compose: (patch: Partial<Draft>) => {
        if (!decided.owners.length) return
        const known = patch.id !== undefined
        const { draft } = prepare('new', undefined, '', undefined)
        const id = known ? `d${patch.id}` : undefined
        take({ how: 'new', draft: { ...draft, ...patch }, ...(id && { draftOf: id }) })
      },
      does: (deed: Deed) => {
        const run = (reading ? inMail() : inList())[deed]
        if (run) return run()
        const [one] = here()
        if (reading || !one) return
        // This needs the mail to be open.
        open(one.id)
        setTimeout(() => desk.does(deed), 360)
      },
      set,
      drop: (ids: string[]) => {
        edit((all) => all.filter(({ id }) => !ids.includes(id)))
        const n = ids.length
        setSaid({ text: `${n === 1 ? 'One mail' : `${n} mails`} deleted for good`, icon: 'trash' })
      },
      answer,
    })
  })

  useLayoutEffect(() => {
    if (!at || (list.current!.dataset.keys === undefined && !side)) return
    list.current!.querySelector(`[data-id="${at}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [at, side])

  // Back in the list, the mail that was open is in view and the keys go on from it.
  const wasOpen = useRef(false)
  useLayoutEffect(() => {
    if (wasOpen.current && !reading) {
      list.current!.focus({ preventScroll: true })
      list.current!.querySelector('.mail[data-on]')?.scrollIntoView({ block: 'nearest' })
    }
    wasOpen.current = !!reading
  }, [reading])
  // Only now everything stands where it belongs.
  const shape = useRef<Shape>(undefined)
  useLayoutEffect(() => {
    if (shape.current) reshape(list.current!, shape.current)
    shape.current = undefined
  })

  const shown = mails.filter((mail) => picked.includes(mail.id))
  const reply = thread && !writing && answersTo(thread)
  // Another name for every other set of buttons, so the bar changes from one into the other.
  const replies =
    reply &&
    `reply ${reply.several} ${!!reply.note} ${thread.messages.at(-1)!.mine} ${reply.wary} ${ai}`
  const note = picked.length ? 'picked' : said?.text
  // Where it stands is decided when it is said. It doesn't change its place while one reads it.
  const { panel } = ui.use()
  const above = useRef(false)
  const lastNote = useRef<string>(undefined)
  if (note !== lastNote.current) {
    if (note) above.current = !!panel && !picked.length
    lastNote.current = note
  }
  const hush = useCallback(() => setSaid(undefined), [])

  const place = !reading ? 'full' : docked ? 'docked' : side ? 'near' : 'away'
  // On its way out, and as long as it waits at the edge, it keeps the look it had there.
  const [narrow, setNarrow] = useState(false)
  const keeps = place !== 'full' && (narrow || isSlim(place))
  if (narrow !== keeps) setNarrow(keeps)
  const slim = keeps || !free
  const letter: Closed['props'] | undefined = mail &&
    thread && {
      mail,
      thread,
      others: source.others(mail, mails),
      nth: rows.findIndex((one) => one.id === mail.id),
      all: Math.max(rows.length, source.total?.() ?? 0),
      menu: asked?.away ? undefined : asked?.kind,
      menuOf: asked?.message?.id,
      sending,
      short: ai ? shorts[mail.id] : undefined,
      related: decided.related,
      does,
    }
  useLayoutEffect(() => {
    shut.current = letter && { props: letter, docked, side }
  })
  const paper = letter ?? leaving?.props
  const sheet = (
    <Sheet
      key={view}
      box={list}
      view={view}
      way={props.way}
      label={words ? 'Found' : box}
      at={at}
      picking={picked.length > 0}
      place={place}
      slim={slim}
      files={attached}
      headed={headed}
      onClick={click}
      onDown={fly}
      onContextMenu={ask}
      onEnter={() => reading && !docked && later(true)}
      onLeave={() => reading && !docked && later(false)}
    >
      <Moves of={layout} calm={!!words || grows} slim={slim} place={place} shape={shape}>
        {!words && <Above box={box} rows={rows} account={props.account} />}
        {box === LETTERS && !words && <Newsletters key={props.account} account={props.account} />}
        {box === 'Drafts' && !words && rows.length > 0 && (
          <div className="sketches">
            {rows.map((mail) => (
              <Sketch
                key={mail.id}
                mail={mail}
                on={mail.id === at}
                picked={picked.includes(mail.id)}
                asked={asked?.kind === 'mail' && asked.ids.includes(mail.id)}
              />
            ))}
          </div>
        )}
        {(box !== 'Drafts' || words) &&
          days.map((day) => (
            <section key={day.name} role="group" aria-label={day.name}>
              {headed && <h2 className="day">{day.name}</h2>}
              {day.mails.map((mail) => (
                <Row
                  key={mail.id}
                  mail={mail}
                  time={time(mail, era(mail.at), headed)}
                  on={mail.id === at}
                  picked={picked.includes(mail.id)}
                  asked={asked?.kind === 'mail' && asked.ids.includes(mail.id)}
                  words={words}
                  shows={shows}
                />
              ))}
            </section>
          ))}
        {!rows.length && (box !== LETTERS || words) && (
          <div className="list-empty">
            <Dots icon={words ? 'search' : (EMPTY[box] ?? 'folder')} />
            <p>
              {words
                ? 'Nothing found'
                : props.syncing
                  ? 'Getting your mail'
                  : (NONE[box] ?? `No mail in ${box}`)}
            </p>
          </div>
        )}
      </Moves>
    </Sheet>
  )

  return (
    <div
      ref={room}
      className="list-box"
      onPointerMove={reach}
      // Above the words of a mail nothing is heard of its moves, only that it came there.
      onPointerOver={reach}
      onPointerLeave={leave}
      style={
        {
          '--left': docked || leaving?.docked ? `${SIDE}px` : '0px',
          '--beside': `${SIDE}px`,
        } as CSSProperties
      }
    >
      {sheet}

      {paper && (
        <Letter {...paper} goes={leaving && (leaving.side && !leaving.docked ? 'beside' : 'all')} />
      )}
      {(reading || leaving) && (
        <button
          type="button"
          className="tab only-icon pin"
          data-on={side || undefined}
          data-drawer={!(docked || leaving?.docked) || undefined}
          inert={!side}
          data-tip={beside ? 'Only show it at the edge' : 'Keep it open'}
          data-deed="beside"
          aria-label={beside ? 'Only show the list at the edge' : 'Keep the list open'}
          aria-pressed={beside}
          onClick={toggleBeside}
          onPointerEnter={() => docked || later(true)}
        >
          <Sign name="sidebar" size={16} />
        </button>
      )}
      {reading && !docked && (
        <div
          className="edge"
          data-near={side || undefined}
          aria-hidden
          onPointerEnter={() => later(true)}
          onPointerLeave={() => later(false)}
          onClick={() => setNear(true)}
        >
          <i />
        </div>
      )}

      <FootBlur />
      {/* The one that folds up is still the same one, so nothing in it jumps. */}
      {[folding?.draft.id === writing?.draft.id ? undefined : folding, writing].map(
        (one) =>
          one && (
            <Write
              key={one.draft.id}
              writing={one}
              gone={one === writing ? undefined : () => setFolding(undefined)}
              again={prepare}
              keep={(draft) => {
                pen.current = draft
                if (one === writing && !isEmpty(draft)) source.keep(draft, true)
              }}
              tall={tall}
              send={(draft, leaves) => send({ ...writing!, draft }, leaves)}
              close={rest}
              drop={drop}
              say={setSaid}
            />
          ),
      )}
      <Bar name={replies || undefined} dock>
        {reply && (
          <Answers
            thread={thread}
            kept={!!half}
            ai={ai}
            busy={busy === reading}
            open={asked?.away ? undefined : asked?.kind}
            does={does}
          />
        )}
      </Bar>
      <Over there={above.current}>
        <Bar
          name={note}
          high={!!reading && !above.current}
          left={docked ? SIDE : 0}
          gone={said && !picked.length ? hush : undefined}
          again={said}
          stay={said?.stay}
        >
          {picked.length ? (
            <>
              <span className="bar-text">
                <Roll n={shown.length} /> selected
              </span>
              <BarButton what={putAway(shown)} act={(what) => act(what, picked)} />
              <BarButton what="trash" act={(what) => act(what, picked)} />
              {/* Last, because its words change. The room for the longer ones is less noticeable here. */}
              <BarButton
                what={shown.some((mail) => mail.unread) ? 'read' : 'unread'}
                act={(what) => act(what, picked)}
              />
              <span className="divider" />
              <button
                type="button"
                className="tab only-icon"
                data-icon="close"
                aria-label="Select nothing"
                onClick={() => setPicked([])}
              >
                <Sign name="close" size={16} />
              </button>
            </>
          ) : said ? (
            <>
              {said.icon && <Sign name={said.icon} size={16} />}
              <span className="bar-text">
                {said.before ? (
                  <>
                    {said.before.length > 1 ? <Roll n={said.before.length} /> : 'Mail'}
                    {`${said.before.length > 1 ? ' mails' : ''} ${said.text}`}
                  </>
                ) : (
                  said.text
                )}
              </span>
              {(said.before || said.label) && (
                <button
                  type="button"
                  className="tab"
                  onClick={() => {
                    if (said.before || said.label === 'Undo') return undo()
                    setSaid(undefined)
                    said.run?.()
                  }}
                >
                  {(said.before || said.label === 'Undo') && <Sign name="undo" size={16} />}
                  {said.before ? 'Undo' : said.label}
                </button>
              )}
            </>
          ) : null}
        </Bar>
      </Over>

      {asked && (
        <Menu
          key={`${asked.kind} ${asked.at.left} ${asked.at.top}`}
          label="Mail"
          at={asked.at}
          away={!!asked.away}
          content={contentOf(asked)}
          onClose={() => setAsked((now) => (now === asked ? undefined : now))}
        />
      )}
    </div>
  )
}

/** You, as one of your addresses. Without one it is the first. */
const meAs = (address: string) => {
  const one = homeOf(address) ?? settings.get().owners[0]!
  const { id = 1, name, signature, aliases = [] } = one
  return { id, email: one.address, name, signature, aliases }
}

/** Who writes: the address whose mail one is looking at, if one can write from it, or the account itself. */
function fromOf(account: string, place: string) {
  const it = homeOf(place)?.address === account ? senderOf(place) : undefined
  const { name = '', address = account } = it ?? senderOf(account) ?? {}
  return { name, address }
}

const blankMail: Mail = {
  id: '',
  account: '',
  who: '',
  subject: '',
  text: '',
  at: 0,
  kind: 'important',
  place: 'drafts',
  unread: false,
  starred: false,
  count: 1,
  files: [],
  big: false,
}

/** What the list shows of a mail that was written here. */
const fromDraft = (draft: Draft): Partial<Mail> => ({
  account: draft.from?.address ?? settings.get().owners[0]?.address ?? '',
  who: draft.to[0]?.name || draft.to[0]?.address || '',
  subject: draft.subject,
  text: wordsOf(draft.html).replace(/\s+/g, ' '),
  files: draft.files.map((one) => one.name),
})
const toDraft = (mail: Mail): Draft =>
  blankDraft(meAs(mail.account), {
    from: { name: '', address: mail.account },
    to: mail.who ? [{ name: mail.who, address: addressOf(mail) }] : [],
    subject: mail.subject,
    html: textToHtml(mail.text),
    files: mail.files.map((name) => ({ name, path: name, size: 2_700_000 })),
  })

/** The mail that was open last, and how the list stood next to it. */
type Closed = {
  props: Omit<ComponentProps<typeof Letter>, 'goes'>
  docked: boolean
  side: boolean
}

type SheetProps = {
  box: { current: HTMLDivElement | null }
  view: string
  way: Way
  label: string
  at: string | undefined
  picking: boolean
  place: Place
  /** Every mail has two lines. */
  slim: boolean
  /** Names of files are shown, so they need their room. */
  files: boolean
  /** The days stand above the mails. If not, every mail says it itself, and that is longer. */
  headed: boolean
  onClick: (e: MouseEvent) => void
  onDown: (e: PointerEvent) => void
  onContextMenu: (e: MouseEvent) => void
  onEnter: () => void
  onLeave: () => void
  children: ReactNode
}

/** The list that has just gone, for the one that comes in the same moment. */
let gone: { list: HTMLElement; top: number } | undefined

/** What scrolls. Every mailbox gets its own. */
function Sheet(props: SheetProps) {
  const { box, view, place } = props
  const own = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = own.current!
    box.current = list
    if (tops.has(view)) list.scrollTop = tops.get(view)!
    // The very first one is just there when the page opens.
    if (tops.size) push(list, props.way, gone?.list, gone?.top)
    gone = undefined
    return () => {
      if (list.dataset.place === 'full') gone = { list, top: list.scrollTop }
      setTimeout(() => (gone = undefined))
      // What was found is something else every time.
      tops.set(props.label === 'Found' ? '' : view, list.scrollTop)
    }
  }, [])
  const was = useRef({ place, slim: props.slim })
  useLayoutEffect(() => {
    const before = was.current
    was.current = { place, slim: props.slim }
    if (before.place !== place) goesTo(own.current!, before.place, place, SIDE)
    // Two lines instead of one is another layout. It fades in on white, instead of jumping there.
    else if (before.slim !== props.slim && !still())
      own.current!.firstElementChild!.animate({ opacity: [0, 1] }, FADE)
  }, [place, props.slim])
  return (
    <div
      ref={own}
      className="list"
      inert={place === 'away'}
      role="listbox"
      aria-label={props.label}
      aria-multiselectable
      aria-activedescendant={props.at && `mail-${props.at}`}
      tabIndex={0}
      data-place={place}
      data-picking={props.picking || undefined}
      data-slim={props.slim || undefined}
      data-files={props.files || undefined}
      data-headed={props.headed || undefined}
      onClick={props.onClick}
      onPointerDown={props.onDown}
      onContextMenu={props.onContextMenu}
      onPointerEnter={props.onEnter}
      onPointerLeave={props.onLeave}
      onPointerMove={(e) => delete e.currentTarget.dataset.keys}
      onScroll={({ currentTarget: it }) => {
        // The next ones are there before one gets to them.
        if (it.scrollHeight - it.scrollTop - it.clientHeight < 1400) source.more?.()
      }}
      onMouseDown={(e) => e.shiftKey && e.preventDefault()}
    >
      {props.children}
    </div>
  )
}

/** Looks where every mail stands right before something changes, and lets them glide afterwards. */
type MovesProps = {
  of: unknown
  calm: boolean
  slim: boolean
  place: Place
  /** What it looked like before a mail was opened or closed next to it. */
  shape: { current: Shape | undefined }
  children: ReactNode
}
class Moves extends Component<MovesProps> {
  sheet = createRef<HTMLDivElement>()
  override getSnapshotBeforeUpdate(was: MovesProps) {
    const { of, calm, slim, place, shape } = this.props
    if (was.slim !== slim && was.place !== place && [was.place, place].includes('full'))
      shape.current = shapeOf(this.sheet.current!.parentElement!)
    // Narrow and wide are two different layouts. From one to the other nothing glides.
    return was.of === of || calm || was.slim !== slim ? null : stand(this.sheet.current!)
  }
  override componentDidUpdate(_: unknown, __: unknown, before: ReturnType<typeof stand> | null) {
    if (before) play(this.sheet.current!, before)
  }
  override render() {
    return (
      <div ref={this.sheet} className="list-sheet">
        {this.props.children}
      </div>
    )
  }
}

const Row = memo(function Row(props: {
  mail: Mail
  time: string
  on: boolean
  picked: boolean
  asked: boolean
  words: string[] | undefined
  /** What somebody wants to see of it. */
  shows: Pick<Settings, 'preview' | 'senders' | 'attached' | 'logos'>
}) {
  const { mail, words, shows } = props
  const mine = mail.place === 'sent' || mail.place === 'drafts'
  const site = siteOf(mail)
  const [file, ...more] = shows.attached ? mail.files : []
  const who = shows.senders === 'address' && mail.who ? addressOf(mail) : mail.who
  // In Spam everybody knows that already.
  const risky = mail.place !== 'spam' && verdictOf(mail).verdict !== 'ok'
  // The buttons come with the mouse. Until then they would only cost time. It has to move for that:
  // a mail can also come to lie below a mouse that stands still.
  const [near, setNear] = useState(false)
  // A logo that only comes in now fades in where the others stand already.
  const [had] = useState(hasLogo(site))
  const late = !had && hasLogo(site)
  return (
    <div
      id={`mail-${mail.id}`}
      role="option"
      aria-selected={props.picked}
      className="mail"
      data-id={mail.id}
      data-new={mail.unread || undefined}
      data-on={props.on || undefined}
      data-asked={props.asked || undefined}
      data-near={near || undefined}
      onPointerMove={() => near || setNear(true)}
    >
      <span className="mail-mark" data-do="pick">
        {hasLogo(site) && <Logo key={String(late)} site={site} late={late} />}
        {risky && (
          <span className="logo mail-risk" role="img" aria-label="Not safe">
            <Sign name="shield-alert" size={20} />
          </span>
        )}
        <span className="mail-dot" role="img" aria-label="Unread" aria-hidden={!mail.unread} />
        <span className="mail-box" />
      </span>
      <span className="mail-who">
        <span>
          {mine && mail.who && <i>To </i>}
          <Marked text={who || 'No recipient'} words={words} />
        </span>
        {mail.count > 1 && <small className="mail-count">{mail.count}</small>}
      </span>
      <span className="mail-what">
        <b>
          <Marked text={mail.subject || 'No subject'} words={words} />
        </b>
        <span>
          <Marked text={brief(mail.text, words ? 'long' : shows.preview)} words={words} />
        </span>
      </span>
      <span className="mail-side">
        {/* What was found can be anywhere. */}
        {words && mail.place !== 'inbox' && <span>{PLACES[mail.place]}</span>}
        {file && (
          <span className="mail-file">
            <Sign name="files" size={14} />
            <span>
              {file}
              {more.length > 0 && ` +${more.length}`}
            </span>
          </span>
        )}
      </span>
      {/* The star has its place here also when there is none, so everything stands in line. */}
      <span className="mail-end">
        <span
          className="mail-star"
          role="img"
          aria-label="Starred"
          data-on={mail.starred || undefined}
        >
          <Sign name="unstar" size={16} />
        </span>
        <time dateTime={new Date(mail.at).toISOString()}>{props.time}</time>
      </span>
      <span className="mail-do">
        {(near ? buttons(mail) : []).map((what) => (
          <button
            key={DOES[what].deed}
            type="button"
            tabIndex={-1}
            className="tab only-icon"
            data-do={what}
            data-tip={DOES[what].label}
            data-deed={DOES[what].deed}
            aria-label={DOES[what].label}
          >
            <Sign name={DOES[what].icon} />
          </button>
        ))}
      </span>
    </div>
  )
})

/** The words that were searched for stand out. */
function Marked({ text, words }: { text: string; words: string[] | undefined }) {
  if (!words?.length) return text
  const all = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return text
    .split(new RegExp(`(${all})`, 'gi'))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
}

/** The two that take turns lie on each other, so the bar is as wide with one as with the other. */
const TURNS: What[] = ['read', 'unread']

function BarButton({ what, act }: { what: What; act: (what: What) => void }) {
  const words = TURNS.includes(what) ? TURNS : [what]
  return (
    <button type="button" className="tab" aria-label={DOES[what].label} onClick={() => act(what)}>
      <Sign name={DOES[what].icon} size={16} />
      <span className="bar-word" aria-hidden>
        {words.map((one) => (
          <span key={one} data-on={one === what || undefined}>
            {DOES[one].label}
          </span>
        ))}
      </span>
    </button>
  )
}
