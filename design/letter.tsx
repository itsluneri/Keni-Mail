import './letter.css'
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { claim, nameOf } from '../src/shared/domain.ts'
import { isCalendar, type Answer } from '../src/shared/invite.ts'
import { replyNote } from '../src/shared/notes.ts'
import { splitQuote } from '../src/shared/quote.ts'
import type { Address, InviteCard, Message, Thread } from '../src/shared/types.ts'
import { prepare } from '../src/web/html.ts'
import { Roll } from './bar.tsx'
import { Files } from './files.tsx'
import { cover } from './find-motion.ts'
import { Frame } from './frame.tsx'
import { Glides } from './glides.tsx'
import { hintOf, type Deed } from './keymap.ts'
import { iconOf } from './label.tsx'
import type { Said, What } from './list.tsx'
import { hasLogo, Logo } from './logo.tsx'
import type { Mail } from './mails.ts'
import { FADE, MOVE, still } from './motion.ts'
import { useRoom } from './room.ts'
import { settings } from './settings.ts'
import { Sign, type SignName } from './signs.tsx'
import { source } from './source.ts'
import type { How } from './write.tsx'

/** The menus that hang on a mail. */
export type MenuKind =
  | 'mail'
  | 'snooze'
  | 'move'
  | 'folder'
  | 'label'
  | 'new-label'
  | 'part'
  | 'who'
  | 'wait'
  | 'day'
  | 'ai'

/** What the AI says about a mail. Without lines it still thinks. */
export type Short = { kind: 'sum' | 'todo'; lines?: string[] }

/** Everything one can do from an open mail. */
export type Reader = {
  back: () => void
  step: (by: 1 | -1) => void
  act: (what: What) => void
  menu: (kind: MenuKind, button: Element, message?: Message) => void
  write: (how: How, message?: Message, to?: string) => void
  suggest: () => void
  /** Sums the mail up or says what is to do. Without a kind it goes away again. */
  short: (kind?: Short['kind']) => void
  set: (patch: Partial<Mail>, said?: string) => void
  /** The same for all mails of this sender. */
  setAll: (patch: Partial<Mail>, said?: string) => void
  say: (said: Said) => void
  find: (who: string) => void
  open: (id: string) => void
}

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const date = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

/** “Today, 03:44”, “Yesterday, 22:05” or “Tue 29 Dec, 19:24”. */
export function when(at: number, comma = ', ') {
  const away = (new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86_400_000
  const near = { '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow' }[Math.round(away)]
  return `${near ?? date.format(at).replace(',', '')}${comma}${clock.format(at)}`
}
/** The same in the middle of a sentence. */
export const whenSaid = (at: number) =>
  when(at, ' at ').replace(/^(Today|Tomorrow|Yesterday)/, (day) => day.toLowerCase())

/** A mail that makes room for the next one, and how far it was scrolled. */
type Gone = { nth: number; top: number; props: Parameters<typeof Letter>[0] }

/** It is in Spam or Trash. */
const isOff = ({ role }: Thread) => role === 'trash' || role === 'junk'

/** One open mail with everything that was written before it. It lies over the list, which waits below. */
export function Letter(props: {
  mail: Mail
  thread: Thread
  /** Other mails of the same sender. */
  others: Mail[]
  /** Which one of how many, counted from 0. Not in the list any more, it is -1. */
  nth: number
  all: number
  menu: MenuKind | undefined
  /** The one mail of the conversation that the open menu is for. */
  menuOf: number | undefined
  /** The answer that hasn't left yet. */
  sending: number | undefined
  short: Short | undefined
  /** Somebody wants to see more from the same sender below it. */
  related: boolean
  /** It was closed, and fades off the list. Over a list at its edge it leaves that part free. */
  goes?: 'all' | 'beside' | undefined
  does: Reader
}) {
  const { mail, thread, nth, all, menu, goes, does } = props
  const { role } = thread
  const own = useRef<HTMLElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  useRoom(sheet, true)
  const [past, setPast] = useState(false)
  const [far, setFar] = useState('')
  const off = isOff(thread)

  // The last mail stays on top and fades, so the page is never empty in between. Whoever goes through them
  // quickly has a few on their way out.
  const latest = useRef(props)
  const [turn, setTurn] = useState<{ nth: number; id: string; gone: Gone[] }>({
    nth: 0,
    id: mail.id,
    gone: [],
  })
  if (turn.id !== mail.id) {
    const last = { nth: turn.nth, top: page.current!.scrollTop, props: latest.current }
    setTurn({
      nth: turn.nth + 1,
      id: mail.id,
      gone: still() ? [] : [...turn.gone, last].slice(-4),
    })
  }
  useLayoutEffect(() => {
    latest.current = props
  })
  const left = (nth: number) =>
    setTurn((now) => ({ ...now, gone: now.gone.filter((one) => one.nth !== nth) }))
  // Only the open one may say what stands between the buttons, also while the last one leaves.
  const open = useRef(0)
  useLayoutEffect(() => {
    open.current = turn.nth
    setFar('')
  }, [turn.nth])

  useLayoutEffect(() => {
    page.current!.scrollTop = 0
    // The keys that scroll should scroll the mail.
    page.current!.focus({ preventScroll: true })
  }, [mail.id])

  // It fades in over the list and off it again. Opened once more on its way out, it comes back from there.
  useLayoutEffect(() => cover(own.current!, page.current!, !goes), [!goes])

  return (
    <article
      ref={own}
      className="letter"
      aria-label={thread.subject}
      data-goes={goes}
      inert={!!goes}
    >
      <div ref={page} className="letter-page" tabIndex={-1}>
        <div ref={sheet} className="letter-sheet">
          <div className="letter-bar">
            <Tool icon="left" label="Back" hint="Esc" onClick={does.back} />
            <Tool
              icon="arrow-up"
              label="Previous"
              deed="last"
              off={nth <= 0}
              onClick={() => does.step(-1)}
            />
            <Tool
              icon="arrow-down"
              label="Next"
              deed="next"
              off={nth < 0 || nth >= all - 1}
              onClick={() => does.step(1)}
            />
            {nth >= 0 && (
              <span className="letter-nth">
                <Roll n={nth + 1} /> of {all}
              </span>
            )}
            <span className="letter-title" data-on={past || undefined} aria-hidden>
              {thread.subject}
            </span>
            {thread.task && thread.task.kind !== 'wait' && (
              <Tool
                icon="check-circle"
                label="Done, nothing left to do"
                deed="done"
                onClick={() => does.set({ done: true, waits: -1 }, 'done')}
              />
            )}
            {off || role === 'archive' ? (
              <Tool
                icon={role === 'junk' ? 'shield-check' : 'read'}
                label={role === 'junk' ? 'Not spam' : 'Move to Inbox'}
                deed="archive"
                onClick={() => does.act('inbox')}
              />
            ) : (
              <Tool
                icon="archive"
                label="Archive"
                deed="archive"
                onClick={() => does.act('archive')}
              />
            )}
            <Tool
              icon="folder"
              label="Move to"
              deed="move"
              menu="move"
              open={menu === 'move'}
              onClick={(button) => does.menu('move', button)}
            />
            <Tool
              icon="tag"
              label="Label"
              deed="label"
              menu="label"
              open={menu === 'label'}
              onClick={(button) => does.menu('label', button)}
            />
            <Tool
              icon="snoozed"
              label={mail.until ? `Comes back ${whenSaid(mail.until)}` : 'Snooze'}
              deed="snooze"
              menu="snooze"
              open={menu === 'snooze' || menu === 'day'}
              onClick={(button) => does.menu('snooze', button)}
            />
            <Tool
              icon={mail.starred ? 'unstar' : 'starred'}
              label={mail.starred ? 'Remove star' : 'Star'}
              deed="star"
              onClick={() => does.act(mail.starred ? 'unstar' : 'star')}
            />
            <Tool icon="trash" label="Trash" deed="trash" onClick={() => does.act('trash')} />
          </div>
          {[...turn.gone, { nth: turn.nth, top: undefined, props }].map((one) => (
            <Talk
              key={one.nth}
              {...one.props}
              off={isOff(one.props.thread)}
              page={page}
              pass={(on) => open.current === one.nth && setPast(on)}
              point={(address) => open.current === one.nth && setFar(address)}
              top={one.top}
              left={() => left(one.nth)}
            />
          ))}
        </div>
      </div>
      <span className="far" data-on={!!far || undefined} aria-hidden>
        {far}
      </span>
    </article>
  )
}

/** Everything below the buttons: the subject, the mails, and what belongs to them. */
function Talk(
  props: Parameters<typeof Letter>[0] & {
    /** It is in Spam or Trash. */
    off: boolean
    page: RefObject<HTMLDivElement | null>
    /** Told when the subject has left the page, so it can stand between the buttons. */
    pass: (past: boolean) => void
    point: (address: string) => void
    /** How far it was scrolled, once another mail takes its place. */
    top: number | undefined
    left: () => void
  },
) {
  const { mail, thread, menu, off, page, top, does } = props
  const { messages } = thread
  const own = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [turned, setTurned] = useState<number[]>([])
  const [whole, setWhole] = useState(false)
  // The last one is open, and your own right before it: that is what they answer to.
  const [known] = useState(() => new Set(messages.map((one) => one.id)))
  const [start] = useState(() => {
    const [before, last] = [messages.at(-2), messages.at(-1)!]
    return new Set([last.id, ...(before?.mine ? [before.id] : [])])
  })
  // What was written since is open too.
  const isOpen = ({ id }: Message) => (start.has(id) || !known.has(id)) !== turned.includes(id)

  // It keeps its place on the screen and ends where the page does, so there is nothing more to scroll.
  useLayoutEffect(() => {
    if (top === undefined) return
    const it = own.current!
    it.style.translate = `0 ${-top}px`
    it.style.height = `${page.current!.clientHeight - it.offsetTop + top}px`
    it.animate({ opacity: [1, 0] }, { ...FADE, fill: 'forwards' }).onfinish = props.left
  }, [top])

  useEffect(() => {
    const seen = new IntersectionObserver(([one]) => props.pass(!one!.isIntersecting), {
      root: page.current,
      rootMargin: '-40px 0px 0px',
    })
    seen.observe(title.current!)
    return () => {
      seen.disconnect()
      props.pass(false)
    }
  }, [])

  // An answer that was just written comes into view.
  const count = useRef(messages.length)
  useEffect(() => {
    if (messages.length > count.current)
      page.current!.scrollTo({ top: page.current!.scrollHeight, behavior: 'smooth' })
    count.current = messages.length
  }, [messages.length])

  const label = settings.get().labels.find((one) => one.id === thread.label)
  const news = messages.findLast((one) => one.unsubscribe)
  const shut = messages.findIndex(isOpen)
  const piled = !whole && shut > 3

  return (
    <Glides
      box={own}
      className={top === undefined ? '' : 'letter-gone'}
      inert={top !== undefined}
      of={[
        messages.length,
        whole,
        thread.task?.kind,
        props.short?.kind,
        !!props.short?.lines,
      ].join()}
    >
      <Glides
        as="header"
        className="letter-head"
        of={[thread.label, thread.muted, mail.until].join()}
      >
        <h1 ref={title}>{thread.subject}</h1>
        {label && (
          <button
            type="button"
            className="label"
            data-color={label.color}
            onClick={(e) => does.menu('label', e.currentTarget)}
          >
            {iconOf(label.icon) && <Sign name={iconOf(label.icon)!} size={12} />}
            {label.name}
          </button>
        )}
        {thread.muted && (
          <button
            type="button"
            className="label"
            data-color=""
            data-tip="New answers skip the inbox. Click to stop that"
            onClick={() => does.set({ muted: false }, 'unmuted')}
          >
            <Sign name="bell-off" size={12} />
            Muted
          </button>
        )}
        {!!mail.until && (
          <span className="label" data-color="">
            <Sign name="snoozed" size={12} />
            Back {whenSaid(mail.until)}
          </span>
        )}
      </Glides>

      {props.short && <Shortly it={props.short} close={() => does.short()} />}
      {messages.map((one, n) => {
        // A long conversation starts with its first mail, and what follows waits in a pile.
        if (piled && n > 0 && n < shut - 1)
          return n === 1 ? (
            <button key="pile" type="button" className="pile" onClick={() => setWhole(true)}>
              <span>{shut - 2} more mails</span>
            </button>
          ) : null
        return (
          <Part
            key={one.id}
            message={one}
            thread={thread}
            account={mail.account}
            open={isOpen(one)}
            last={n === messages.length - 1}
            news={one === news && !off}
            sending={one.id === props.sending}
            menu={props.menuOf === one.id ? menu : undefined}
            point={props.point}
            turn={() =>
              setTurned(
                turned.includes(one.id)
                  ? turned.filter((id) => id !== one.id)
                  : [...turned, one.id],
              )
            }
            does={does}
          />
        )
      })}

      {thread.task?.kind === 'follow' && <Follow thread={thread} open={menu} does={does} />}
      {props.related && <Related mails={props.others} who={mail.who} does={does} />}
    </Glides>
  )
}

/** Stands above the mail: what is in it in a few lines, or what one has to do. */
function Shortly({ it, close }: { it: Short; close: () => void }) {
  return (
    <section className="short" aria-label="From the AI">
      <h2>
        <Sign name="ask" size={16} />
        {it.kind === 'sum' ? 'In short' : 'What you have to do'}
        <button type="button" className="tab only-icon" aria-label="Close" onClick={close}>
          <Sign name="close" size={14} />
        </button>
      </h2>
      {!it.lines ? (
        <div className="body-waits" role="status" aria-label="The AI is reading">
          <i />
          <i />
        </div>
      ) : it.lines.length ? (
        <ul>
          {it.lines.map((one) => (
            <li key={one}>{one}</li>
          ))}
        </ul>
      ) : (
        <p>Nothing. You can put this one away.</p>
      )}
    </section>
  )
}

function Tool(props: {
  icon: SignName
  label: string
  /** Its key, if that is always the same. Else what the key is for. */
  hint?: string
  deed?: Deed | undefined
  /** The keys find the button of a menu by this. */
  menu?: MenuKind
  open?: boolean
  off?: boolean
  onClick: (button: Element) => void
}) {
  return (
    <button
      type="button"
      className="tab only-icon"
      data-icon={props.icon}
      data-menu={props.menu}
      data-tip={props.label}
      data-key={props.hint}
      data-deed={props.deed}
      aria-label={props.label}
      aria-expanded={props.open}
      disabled={props.off}
      onClick={(e) => props.onClick(e.currentTarget)}
    >
      <Sign name={props.icon} />
    </button>
  )
}

/** “to you, Marek Dvorak and Noah Berg” */
function toWhom(message: Message, account: string) {
  const names = [...message.to, ...message.cc].map((one) =>
    one.address === account ? (message.mine ? 'yourself' : 'you') : nameOf(one),
  )
  if (!names.length) return ''
  if (names.length > 3) return `to ${names.slice(0, 2).join(', ')} and ${names.length - 2} others`
  return `to ${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names.at(-1)}`
}

/** The event in a mail. A real one is read by the engine first. */
function useInvite(message: Message) {
  const asks = message.loaded && message.attachments.some(isCalendar)
  const got = useMemo(() => (asks ? source.invite(message) : null), [message.id, asks])
  const [late, setLate] = useState<InviteCard | null>(null)
  useEffect(() => {
    if (!(got instanceof Promise)) return
    let live = true
    got.then(
      (one) => live && setLate(one),
      () => {},
    )
    return () => {
      live = false
    }
  }, [got])
  return got instanceof Promise ? late : got
}

/** One mail of a conversation. Folded up it is one line. */
function Part(props: {
  message: Message
  thread: Thread
  /** Your address. */
  account: string
  open: boolean
  last: boolean
  /** It comes from a newsletter one can leave. */
  news: boolean
  sending: boolean
  menu: MenuKind | undefined
  turn: () => void
  point: (address: string) => void
  does: Reader
}) {
  const { message, thread, open, does } = props
  const { mine } = message
  const junk = thread.role === 'junk'
  const wary = !mine && (junk || message.verdict !== 'ok')
  const risky = !mine && (message.verdict === 'danger' || message.verdict === 'spam')
  const [shown, setShown] = useState(!risky)
  const [details, setDetails] = useState(false)
  const invite = useInvite(message)
  const name = mine ? 'You' : nameOf(message.from)
  const files = message.attachments.filter((one) => !one.inline && !(invite && isCalendar(one)))

  // It opens and folds in one movement, whatever is in it.
  const box = useRef<HTMLElement>(null)
  const was = useRef<{ tall: number; fresh: string }>(undefined)
  const change = (fresh: string, how: () => void) => {
    was.current = { tall: box.current!.offsetHeight, fresh }
    how()
  }
  useLayoutEffect(() => {
    const [it, before] = [box.current!, was.current]
    was.current = undefined
    if (!before || still()) return
    it.animate({ height: [`${before.tall}px`, `${it.offsetHeight}px`] }, MOVE)
    for (const one of it.querySelectorAll(before.fresh)) one.animate({ opacity: [0, 1] }, FADE)
  }, [open, shown])
  const turn = () => change(':scope > *', props.turn)

  const follow = (address: string, text: string) => {
    props.point('')
    if (/^mailto:/i.test(address)) return does.write('new', undefined, address.slice(7))
    const { says, host } = claim(text, address)
    const go = () => source.open(address)
    if (!wary && !says) return go()
    does.say({
      text: says ? `This link says ${says} but goes to ${host}` : `This link goes to ${host}`,
      icon: 'shield-alert',
      label: 'Open anyway',
      run: go,
    })
  }

  if (!open)
    return (
      <section ref={box} className="part" data-shut data-mine={mine || undefined}>
        <button type="button" className="part-line" onClick={turn}>
          {hasLogo(message.logo) && <Logo site={message.logo} />}
          <b>{name}</b>
          <span>{message.snippet}</span>
          <time>{when(message.date)}</time>
        </button>
      </section>
    )

  return (
    <section
      ref={box}
      className="part"
      data-mine={mine || undefined}
      data-verdict={wary ? (junk && !risky ? 'junk' : message.verdict) : undefined}
      data-base={(shown && files.length > 0) || undefined}
    >
      <div className="part-sheet">
        {wary && (
          <Warning
            message={message}
            junk={junk}
            shown={shown}
            show={risky ? () => change('.part-in, .files', () => setShown(!shown)) : undefined}
            does={does}
          />
        )}
        {shown && (
          <Glides className="part-in" of={details}>
            <Glides as="header" className="part-head" of={message.left}>
              {hasLogo(message.logo) && <Logo site={message.logo} size={36} />}
              <div className="part-who">
                <button
                  type="button"
                  className="part-name"
                  disabled={mine}
                  aria-expanded={props.menu === 'who'}
                  onClick={(e) => does.menu('who', e.currentTarget, message)}
                >
                  <b>{name}</b>
                  {name !== message.from.address && <span>{message.from.address}</span>}
                </button>
                <button
                  type="button"
                  className="part-to"
                  aria-expanded={details}
                  onClick={() => setDetails(!details)}
                >
                  {toWhom(message, props.account)}
                  <Sign name="chevron-down" size={12} />
                </button>
              </div>
              {props.news && <Leave message={message} who={name} does={does} />}
              <time
                dateTime={new Date(message.date).toISOString()}
                onClick={props.last ? undefined : turn}
              >
                {props.sending
                  ? 'Sending'
                  : message.date > Date.now()
                    ? `Leaves ${whenSaid(message.date)}`
                    : when(message.date)}
              </time>
              <span className="part-do">
                <Tool
                  icon="reply"
                  label="Reply"
                  deed={props.last ? 'reply' : undefined}
                  onClick={() => does.write('reply', message)}
                />
                <Tool
                  icon="forward"
                  label="Forward"
                  deed={props.last ? 'forward' : undefined}
                  onClick={() => does.write('forward', message)}
                />
                <Tool
                  icon="dots"
                  label="More"
                  open={props.menu === 'part'}
                  onClick={(button) => does.menu('part', button, message)}
                />
              </span>
            </Glides>
            {details && <Details message={message} />}
            {invite && <Invite message={message} invite={invite} wary={wary} does={does} />}
            <Body
              message={message}
              wary={wary}
              follow={follow}
              point={props.point}
              always={() =>
                does.setAll({ pictures: true }, `Pictures of ${name} are always shown now`)
              }
            />
          </Glides>
        )}
      </div>
      {shown && files.length > 0 && <Files files={files} wary={wary} say={does.say} />}
    </section>
  )
}

function Details({ message }: { message: Message }) {
  const people = (list: Address[]) =>
    list.map((one) => (one.name ? `${one.name} <${one.address}>` : one.address)).join(', ')
  const rows: [string, string][] = [
    ['From', people([message.from])],
    ['To', people(message.to)],
    ['Cc', people(message.cc)],
    ['Answers go to', people(message.replyTo)],
    [
      'Date',
      new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short' }).format(
        message.date,
      ),
    ],
  ]
  return (
    <dl className="details">
      {rows.map(
        ([name, value]) =>
          value && (
            <Fragment key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </Fragment>
          ),
      )}
    </dl>
  )
}

function Leave({ message, who, does }: { message: Message; who: string; does: Reader }) {
  if (message.left) return <span className="part-left">Unsubscribed</span>
  return (
    <button
      type="button"
      className="pill part-leave"
      onClick={() => does.setAll({ left: Date.now() }, `Unsubscribed from ${who}`)}
    >
      Unsubscribe
    </button>
  )
}

const NAMED = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+|“[^”]+”|\b[\w-]+(?:\.[\w-]+)+\b)/

/** What is wrong with it in a few words, taken from the first reason of the spam check. */
function verdictTitle({ verdict, why: [first = ''] }: Message, junk: boolean) {
  const twin = /^You know (.+) as /.exec(first)?.[1]
  if (twin) return `This isn’t the ${twin} you know`
  const copied = / looks like (.+), but/.exec(first)?.[1]
  // Mail that was judged before has it in small letters.
  if (copied)
    return `This isn’t ${/[A-Z]/.test(copied) ? copied : copied[0]!.toUpperCase() + copied.slice(1)}`
  const posed = /^It warns you in the name of (.+), but /.exec(first)?.[1]
  if (posed) return `This isn’t ${posed}`
  if (first.includes('can run on your computer')) return 'The file in this mail is a program'
  const signed = /^It’s signed “(.+?)”/.exec(first)?.[1]
  if (signed) return `This doesn’t come from ${signed}`
  if (first.includes('couldn’t be confirmed')) return 'Nobody can say who sent this'
  if (first.includes('links don’t go')) return 'The links in this mail lie'
  if (verdict === 'danger') return 'Be careful with this mail'
  if (junk) return 'This is in Spam'
  return verdict === 'spam' ? 'This looks like spam' : 'This could be spam'
}

/** Lies over a mail that isn't safe: what is wrong, and what one can do. The mail itself waits below. */
function Warning(props: {
  message: Message
  junk: boolean
  shown: boolean
  show: (() => void) | undefined
  does: Reader
}) {
  const { message, junk, shown, show, does } = props
  const title = verdictTitle(message, junk)
  return (
    <div className="warning" role="alert">
      <Sign name={message.verdict === 'ok' ? 'octagon' : 'shield-alert'} size={22} />
      <div className="warning-says">
        <h2>{title}</h2>
        {message.why.map((one) => (
          <p key={one}>
            {one.split(NAMED).map((part, n) => (n % 2 ? <b key={n}>{part}</b> : part))}
          </p>
        ))}
        {!message.why.length && <p>Pictures are off, and links ask before they open.</p>}
        {show && (
          <p className="warning-from">
            It came from <b>{message.from.address}</b>
          </p>
        )}
      </div>
      <div className="warning-do">
        {junk ? (
          <button type="button" className="pill" data-red onClick={() => does.act('trash')}>
            <Sign name="trash" size={16} />
            Trash
          </button>
        ) : (
          <button
            type="button"
            className="pill"
            data-red
            onClick={() => does.set({ place: 'spam' }, 'moved to Spam')}
          >
            <Sign name="octagon" size={16} />
            Move to Spam
          </button>
        )}
        <button
          type="button"
          className="pill"
          onClick={() =>
            junk
              ? does.set({ place: 'inbox', trusted: true }, 'moved to Inbox')
              : does.set({ trusted: true })
          }
        >
          {junk ? 'Not spam' : 'It’s fine'}
        </button>
        {show && (
          <button type="button" className="tab warning-show" aria-expanded={shown} onClick={show}>
            <Sign name={shown ? 'hide' : 'eye'} size={16} />
            {shown ? 'Hide the mail' : 'Show the mail'}
          </button>
        )}
      </div>
    </div>
  )
}

const LINK =
  /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’]|(?<![\w.+-])[\w.+-]{1,64}@[\w-]+\.[\w.-]*\w)/g

/** Plain text, with its addresses as links. */
const Linked = ({ text }: { text: string }) =>
  text.split(LINK).map((part, n) =>
    n % 2 ? (
      <a key={n} href={part.startsWith('http') ? part : `mailto:${part}`}>
        {part}
      </a>
    ) : (
      part
    ),
  )

const SIGNED = /\n(-- ?\n[\s\S]*|(?:Sent from my|Get Outlook for) [^\n]*\s*)$/

const NOTHING: Record<string, string> = {}

/** What stands in a mail: plain words, a few tags, or a whole page of its own. */
function Body(props: {
  message: Message
  wary: boolean
  follow: (address: string, text: string) => void
  point: (address: string) => void
  always: () => void
}) {
  const { message, wary, follow, point } = props
  const [allowed, setAllowed] = useState(false)
  const [quote, setQuote] = useState(false)
  const [inline, setInline] = useState(NOTHING)
  const ready = useMemo(
    () => (message.html.trim() ? prepare(message.html) : undefined),
    [message.html],
  )
  const text = useMemo(() => {
    const { visible, quoted } = splitQuote(message.text.trim())
    const [, signed = ''] = SIGNED.exec(`\n${visible}`) ?? []
    return { words: visible.slice(0, visible.length - signed.length).trim(), signed, quoted }
  }, [message.text])
  const images = allowed || (!wary && message.images)
  const embeds = /cid:/i.test(message.html)
  useEffect(() => {
    if (!embeds) return
    let live = true
    source.inline(message).then(
      (found) => live && setInline(found),
      () => {},
    )
    return () => {
      live = false
    }
  }, [embeds, message.id])

  /** Links in here do the same as the ones in a frame. */
  const words = (inside: ReactNode) => (
    <Glides
      className="prose"
      of={quote}
      onClick={(e) => {
        const link = (e.target as Element).closest('a[href]')
        if (!link) return
        e.preventDefault()
        follow(link.getAttribute('href')!, link.textContent ?? '')
      }}
      onMouseOver={(e) =>
        point((e.target as Element).closest('a[href]')?.getAttribute('href') ?? '')
      }
      onMouseLeave={() => point('')}
    >
      {inside}
    </Glides>
  )

  const quoted = ready ? !!ready.quote : !!text.quoted
  const covered = ready?.kind === 'full' && ready.remote > 0 && !images
  return (
    <Glides of={[covered, message.loaded].join()}>
      {covered && (
        <div className="shades">
          <Sign name="image" size={16} />
          <span>Pictures are off</span>
          <button type="button" className="tab" onClick={() => setAllowed(true)}>
            Show
          </button>
          {!wary && (
            <button type="button" className="tab" onClick={props.always}>
              Always for this sender
            </button>
          )}
        </div>
      )}
      {!message.loaded ? (
        <div className="body-waits" role="status" aria-label="Getting this mail">
          <i />
          <i />
          <i />
        </div>
      ) : ready?.kind === 'full' ? (
        <Frame
          content={ready}
          images={images}
          quote={quote}
          inline={inline}
          follow={follow}
          point={point}
        />
      ) : ready ? (
        words(
          <>
            <div dangerouslySetInnerHTML={{ __html: ready.body }} />
            {quote && <div className="quoted" dangerouslySetInnerHTML={{ __html: ready.quote }} />}
          </>,
        )
      ) : (
        words(
          <>
            <p>
              <Linked text={text.words || 'This mail is empty.'} />
            </p>
            {text.signed && <p className="signed">{text.signed}</p>}
            {quote && (
              <div className="quoted">
                <Linked text={text.quoted} />
              </div>
            )}
          </>,
        )
      )}
      {quoted && (
        <button
          type="button"
          className="earlier"
          aria-label={quote ? 'Hide earlier text' : 'Show earlier text'}
          aria-expanded={quote}
          data-tip={quote ? 'Hide earlier text' : 'Show earlier text'}
          onClick={() => setQuote(!quote)}
        >
          <i />
          <i />
          <i />
        </button>
      )}
    </Glides>
  )
}

const month = new Intl.DateTimeFormat('en', { month: 'short' })
const ANSWERS: [Answer, string][] = [
  ['yes', 'Accept'],
  ['maybe', 'Maybe'],
  ['no', 'Decline'],
]
const SAID = { yes: 'You said yes', maybe: 'You said maybe', no: 'You said no' }
const THEY = { yes: 'said yes', maybe: 'said maybe', no: 'said no', '': 'hasn’t answered' }

/** The event in a mail, read from its calendar file. */
function Invite(props: { message: Message; invite: InviteCard; wary: boolean; does: Reader }) {
  const { invite, wary, does } = props
  const [answer, setAnswer] = useState(invite.answer)
  const [again, setAgain] = useState(false)
  const { title, place, link, start, end, allDay, repeats, organizer, guests, kind } = invite
  const others = guests.filter((one) => one.address !== organizer?.address && one.name)
  const over = end < Date.now() && !repeats
  const asks = kind === 'invite' && !!organizer && !over && !wary
  const say = (next: Answer) => {
    setAnswer(next)
    setAgain(false)
    source.answer(props.message, next).then(
      () => does.say({ text: `${nameOf(organizer!)} gets your answer`, icon: 'check' }),
      (error: Error) => {
        setAnswer(answer)
        does.say({ text: error.message, icon: 'help' })
      },
    )
  }
  return (
    <section className="invite" aria-label="Invitation">
      <span className="invite-day" aria-hidden>
        <small>{month.format(start)}</small>
        <b>{new Date(start).getDate()}</b>
      </span>
      <div className="invite-what">
        <h2>{title}</h2>
        <p>
          {allDay
            ? when(start).replace(/,.*/, ', all day')
            : `${when(start)} to ${clock.format(end)}`}
          {repeats && `, ${repeats.toLowerCase()}`}
        </p>
        {place && <p>{place}</p>}
        {organizer && (
          <p className="invite-who">
            {`From ${nameOf(organizer)}. `}
            {others.map((one, n) => (
              <Fragment key={one.address}>
                {n > 0 && ', '}
                {nameOf(one)} {THEY[one.answer]}
              </Fragment>
            ))}
          </p>
        )}
      </div>
      <Glides className="invite-do" of={[answer, again].join()}>
        {over && <span className="invite-said">This is over</span>}
        {asks &&
          (answer && !again ? (
            <>
              <span className="invite-said">
                <Sign name={answer === 'no' ? 'remove' : 'check-circle'} size={16} />
                {SAID[answer]}
              </span>
              <button type="button" className="tab" onClick={() => setAgain(true)}>
                Change
              </button>
            </>
          ) : (
            ANSWERS.map(([key, word], n) => (
              <button
                key={key}
                type="button"
                className="pill"
                data-main={!n || undefined}
                onClick={() => say(key)}
              >
                {word}
              </button>
            ))
          ))}
        <span className="grow" />
        {link && !over && !wary && (
          <button
            type="button"
            className="tab"
            data-tip={link.replace('https://', '')}
            onClick={() => source.open(link)}
          >
            Join call
          </button>
        )}
        {!wary && (
          <button type="button" className="tab" onClick={() => source.calendar(invite)}>
            <Sign name="calendar" size={16} />
            Add to calendar
          </button>
        )}
      </Glides>
    </section>
  )
}

const DAY = 86_400_000

/** A reminder that is ready to be sent, below a mail that nobody has answered. */
function Follow(props: { thread: Thread; open: MenuKind | undefined; does: Reader }) {
  const { thread, does } = props
  const days = Math.max(1, Math.round((Date.now() - thread.task!.since) / DAY))
  return (
    <section className="follow" aria-label="Reminder">
      <h2>
        <Sign name="snoozed" size={16} />
        No answer for {days === 1 ? 'a day' : `${days} days`}
      </h2>
      <p>{thread.nudge}</p>
      <div>
        <button type="button" className="pill" onClick={() => does.write('nudge')}>
          <Sign name="reply" size={16} />
          Open as reply
        </button>
        <button
          type="button"
          className="tab"
          data-menu="wait"
          aria-expanded={props.open === 'wait'}
          onClick={(e) => does.menu('wait', e.currentTarget)}
        >
          Wait longer
        </button>
        <button type="button" className="tab" onClick={() => does.set({ waits: -1 })}>
          Not needed
        </button>
      </div>
    </section>
  )
}

function Related({ mails, who, does }: { mails: Mail[]; who: string; does: Reader }) {
  if (!mails.length) return null
  return (
    <section className="related" aria-label={`More from ${who}`}>
      <header>
        <h2>More from {who}</h2>
        <button type="button" className="tab" onClick={() => does.find(who)}>
          See all
        </button>
      </header>
      {mails.map((mail) => (
        <button
          key={mail.id}
          type="button"
          className="related-line"
          data-new={mail.unread || undefined}
          onClick={() => does.open(mail.id)}
        >
          <b>{mail.subject}</b>
          <span>{mail.text}</span>
          <time>{when(mail.at).replace(/, .*/, '')}</time>
        </button>
      ))}
    </section>
  )
}

/** The key for something, if it has one. */
function Key({ of }: { of: Deed }) {
  const key = hintOf(of)
  return key ? <kbd>{key}</kbd> : null
}

/** Stands in the bar at the bottom as long as a mail is open: answering is always one click away. */
export function Answers(props: {
  thread: Thread
  /** Something was already written. */
  kept: boolean
  /** The AI is writing. */
  busy: boolean
  ai: boolean
  open: MenuKind | undefined
  does: Reader
}) {
  const { thread, does } = props
  const last = thread.messages.at(-1)!
  const { several, note, wary } = answersTo(thread)
  const waits = thread.task?.kind === 'wait' ? thread.task.until : 0
  return (
    <>
      {/* Nobody should be drawn into answering a scam. */}
      <button
        type="button"
        className={wary ? 'tab' : 'tab bar-main'}
        onClick={() => does.write('reply')}
      >
        <Sign name="reply" size={16} />
        {props.kept ? 'Go on writing' : 'Reply'}
        <Key of="reply" />
      </button>
      {several && (
        <button type="button" className="tab" onClick={() => does.write('all')}>
          <Sign name="users" size={16} />
          Reply all
          <Key of="everyone" />
        </button>
      )}
      <button type="button" className="tab" onClick={() => does.write('forward')}>
        <Sign name="forward" size={16} />
        Forward
        <Key of="forward" />
      </button>
      {note ? (
        <>
          <span className="divider" />
          <span className="bar-note">Replies aren’t read</span>
        </>
      ) : last.mine ? (
        <>
          <span className="divider" />
          <button
            type="button"
            className="tab"
            data-menu="wait"
            aria-expanded={props.open === 'wait'}
            onClick={(e) => does.menu('wait', e.currentTarget)}
          >
            <Sign name="snoozed" size={16} />
            {waits ? `Comes back ${whenSaid(waits)}` : 'Wait for an answer'}
            <Key of="wait" />
          </button>
        </>
      ) : (
        props.ai &&
        !wary && (
          <>
            <span className="divider" />
            {/* Nobody waits for an answer to a newsletter, there it helps to know what is in it. */}
            <button
              type="button"
              className="tab"
              data-busy={props.busy || undefined}
              disabled={props.busy}
              onClick={last.unsubscribe ? () => does.short('sum') : does.suggest}
            >
              <Sign name="ask" size={16} />
              {props.busy ? 'Writing' : last.unsubscribe ? 'Sum it up' : 'Suggest'}
              {!last.unsubscribe && <Key of="suggest" />}
            </button>
            <button
              type="button"
              className="tab only-icon bar-more"
              data-menu="ai"
              aria-label="More with AI"
              aria-expanded={props.open === 'ai'}
              onClick={(e) => does.menu('ai', e.currentTarget)}
            >
              <Sign name="chevron-down" size={14} />
            </button>
          </>
        )
      )}
    </>
  )
}

/** Who would get an answer, and whether anybody reads it. */
export function answersTo(thread: Thread) {
  const last = thread.messages.at(-1)!
  return {
    several: last.to.length + last.cc.length > 1,
    note: replyNote(last.mine ? undefined : last),
    wary: !last.mine && (thread.role === 'junk' || last.verdict !== 'ok'),
  }
}
