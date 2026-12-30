import './list.css'
import {
  cloneElement,
  Component,
  createRef,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { eras } from '../src/shared/eras.ts'
import { Dots } from '../src/web/Dots.tsx'
import type { IconName } from '../src/web/icons.tsx'
import { Bar, Roll } from './bar.tsx'
import { hasLogo, Logo } from './logo.tsx'
import { comes, goes, play, stand, type Way } from './list-motion.ts'
import { putAway, siteOf, type Mail } from './mails.ts'
import { Menu, type At } from './menu.tsx'
import { mailMenu } from './menus.ts'
import { Sign, type SignName } from './signs.tsx'
import { Tip } from './tip.tsx'

/** What can be done with mails. The icon shows how the mail is now, so it changes when it is done. The
    ones that take a mail out of the list say so, and can be undone. */
const DOES = {
  read: { label: 'Mark as read', icon: 'mail', key: 'U', patch: { unread: false } },
  unread: { label: 'Mark as unread', icon: 'seen', key: 'U', patch: { unread: true } },
  star: { label: 'Star', icon: 'starred', key: 'S', patch: { starred: true } },
  unstar: { label: 'Remove star', icon: 'unstar', key: 'S', patch: { starred: false } },
  archive: {
    label: 'Archive',
    icon: 'archive',
    key: 'E',
    patch: { place: 'archive' },
    said: 'archived',
  },
  inbox: {
    label: 'Move to Inbox',
    icon: 'read',
    key: 'E',
    patch: { place: 'inbox' },
    said: 'moved to Inbox',
  },
  trash: {
    label: 'Trash',
    icon: 'trash',
    key: '#',
    patch: { place: 'trash' },
    said: 'moved to Trash',
  },
} satisfies Record<
  string,
  { label: string; icon: SignName; key: string; patch: Partial<Mail>; said?: string }
>
export type What = keyof typeof DOES

const isWhat = (what: string | undefined): what is What => !!what && what in DOES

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

/** Only what the name of the day above doesn't say already. */
function time({ at, until }: Mail, day: string) {
  if (until) return `Tomorrow ${clock.format(until)}`
  if (day === 'Today' || day === 'Yesterday') return clock.format(at)
  const date = new Date(at)
  return day === 'This week' ? weekday.format(date) : `${date.getDate()} ${month.format(date)}`
}

const EMPTY: Record<string, IconName> = {
  Inbox: 'inbox',
  Important: 'flag',
  News: 'mail-letter',
  Notifications: 'bell',
  Other: 'grid',
  Sent: 'send',
  Drafts: 'pencil',
  Starred: 'star',
  Snoozed: 'clock',
  Newsletters: 'mail-open',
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

export function List(props: {
  mails: Mail[]
  /** The ones to show, the newest first. */
  rows: Mail[]
  box: string
  /** Another one means other mails: they come in from a side. */
  view: string
  way: Way
  /** What is searched for. */
  words?: string[]
  change: (mails: Mail[]) => void
}) {
  const { mails, rows, box, view, words, change } = props
  /** The one you are on, and the ones that are picked. */
  const [at, setAt] = useState<string>()
  const [picked, setPicked] = useState<string[]>([])
  const [said, setSaid] = useState<{ text: string; before: Mail[] }>()
  const [asked, setAsked] = useState<{ ids: string[]; at: At }>()
  const list = useRef<HTMLDivElement>(null)
  /** Where picking a whole range starts. */
  const first = useRef<string>(undefined)

  // The last mailbox stays on the page until it has faded. Taking it off and putting it back for that
  // would make the browser work out all its mails again.
  const [last, setLast] = useState(view)
  const [old, setOld] = useState<ReactElement<SheetProps>>()
  // Both keep their order. One that is moved on the page loses how far down it was.
  const [order, setOrder] = useState([view])
  const sheetNow = useRef<ReactElement<SheetProps>>(undefined)
  if (last !== view) {
    setLast(view)
    setAt(undefined)
    setPicked([])
    setOld(props.way === 'type' ? undefined : sheetNow.current)
    if (!order.includes(view)) setOrder([last, view])
  }

  const days = useMemo(() => {
    const era = eras(1)
    const out: { name: string; mails: Mail[] }[] = []
    for (const mail of rows) {
      const name = words ? `${rows.length} found` : era(mail.at)
      if (out.at(-1)?.name !== name) out.push({ name, mails: [] })
      out.at(-1)!.mails.push(mail)
    }
    return out
  }, [rows, words])
  const era = useMemo(() => eras(1), [rows])

  const set = (ids: string[], patch: Partial<Mail>, text?: string) => {
    if (!ids.length) return
    if (text) {
      const before = mails.filter((mail) => ids.includes(mail.id))
      // The same once more while the bar still says it: then all of it can be undone.
      setSaid((last) => ({
        text,
        before: [...(last?.text === text ? last.before : []), ...before],
      }))
      setPicked([])
      // The next one that stays is the one you are on then.
      if (at && ids.includes(at)) {
        const nth = rows.findIndex((mail) => mail.id === at)
        const stays = (mail: Mail) => !ids.includes(mail.id)
        setAt((rows.slice(nth).find(stays) ?? rows.slice(0, nth).findLast(stays))?.id)
      }
    }
    change(mails.map((mail) => (ids.includes(mail.id) ? { ...mail, ...patch } : mail)))
  }
  const act = (what: What, ids: string[]) => {
    const does: { patch: Partial<Mail>; said?: string } = DOES[what]
    set(ids, does.said ? { ...does.patch, until: undefined } : does.patch, does.said)
  }
  const undo = () => {
    if (!said) return
    const before = new Map(said.before.map((mail) => [mail.id, mail]))
    change(mails.map((mail) => before.get(mail.id) ?? mail))
    setSaid(undefined)
  }

  const open = (id: string) => {
    setAt(id)
    first.current = id
    if (mails.find((mail) => mail.id === id)?.unread) act('read', [id])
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

  const find = (e: MouseEvent) => (e.target as Element).closest<HTMLElement>('.mail')?.dataset.id
  const click = (e: MouseEvent) => {
    const id = find(e)
    if (!id) return
    const what = (e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do
    if (isWhat(what)) act(what, [id])
    else if (what === 'pick' || e.ctrlKey || e.metaKey || e.shiftKey) pick(id, e.shiftKey)
    else open(id)
  }
  const ask = (e: MouseEvent) => {
    e.preventDefault()
    const id = find(e) ?? at
    if (!id) return
    // From the keyboard there is no mouse to open it at.
    const row = list.current!.querySelector(`[data-id="${id}"]`)!.getBoundingClientRect()
    const mouse = find(e) !== undefined
    setAsked({
      ids: picked.includes(id) ? picked : [id],
      at: mouse
        ? { left: e.clientX, top: e.clientY }
        : { left: row.left + 28, top: row.bottom + 2 },
    })
  }

  const press = (e: KeyboardEvent) => {
    const target = e.target instanceof Element ? e.target : document.body
    if (target.closest('input, textarea') || asked || document.querySelector('.menu:not([inert])'))
      return
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') undo()
      else if (key === 'a' && rows.length) {
        e.preventDefault()
        setPicked(rows.map((mail) => mail.id))
      }
      return
    }
    // With the mouse on a mail, that is the one you are on.
    const { keys } = list.current!.dataset
    const under = list.current!.querySelector<HTMLElement>('.mail:hover')?.dataset.id
    const now = keys === undefined ? (under ?? at) : at
    const ids = picked.length ? picked : now ? [now] : []
    const some = mails.filter((mail) => ids.includes(mail.id))
    const step = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 }[key]
    if (step) {
      e.preventDefault()
      const nth = rows.findIndex((mail) => mail.id === now)
      const next = rows[nth < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, nth + step))]
      if (!next) return
      list.current!.dataset.keys = ''
      setAt(next.id)
      if (e.shiftKey) {
        setPicked([...new Set([...picked, ...(now ? [now] : []), next.id])])
      } else first.current = next.id
    } else if (key === 'Escape') {
      if (picked.length) setPicked([])
      else setAt(undefined)
    } else if (key === 'z') undo()
    else if (!ids.length) return
    else if ((key === 'Enter' || key === ' ') && !target.closest('button')) {
      e.preventDefault()
      if (key === ' ') pick(now ?? ids[0]!)
      else open(now ?? ids[0]!)
    } else if (key === 'x') pick(now ?? ids[0]!)
    else if (key === 'e' && some.every((mail) => mail.place !== 'drafts')) act(putAway(some), ids)
    else if (key === '#' || key === 'Delete' || key === 'Backspace') act('trash', ids)
    else if (key === 's') act(some.every((mail) => mail.starred) ? 'unstar' : 'star', ids)
    else if (key === 'u') act(some.some((mail) => mail.unread) ? 'read' : 'unread', ids)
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

  useLayoutEffect(() => {
    if (!at || list.current!.dataset.keys === undefined) return
    list.current!.querySelector(`[data-id="${at}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const shown = mails.filter((mail) => picked.includes(mail.id))
  const bar = picked.length ? 'picked' : said?.text
  const hush = useCallback(() => setSaid(undefined), [])

  const sheet = (
    <Sheet
      key={view}
      box={list}
      view={view}
      way={props.way}
      label={words ? 'Found' : box}
      at={at}
      picking={picked.length > 0}
      onClick={click}
      onContextMenu={ask}
    >
      <Moves of={rows} calm={!!words}>
        {days.map((day) => (
          <section key={day.name} role="group" aria-label={day.name}>
            <h2 className="day">{day.name}</h2>
            {day.mails.map((mail) => (
              <Row
                key={mail.id}
                mail={mail}
                time={time(mail, era(mail.at))}
                on={mail.id === at}
                picked={picked.includes(mail.id)}
                asked={!!asked?.ids.includes(mail.id)}
                words={words}
              />
            ))}
          </section>
        ))}
        {!rows.length && (
          <div className="list-empty">
            <Dots icon={words ? 'search' : (EMPTY[box] ?? 'inbox')} />
            <p>{words ? 'Nothing found' : `No mail in ${box}`}</p>
          </div>
        )}
      </Moves>
    </Sheet>
  )
  useLayoutEffect(() => {
    sheetNow.current = sheet
  })

  return (
    <div className="list-box">
      {order.map((one) => {
        if (one === view) return sheet
        const leaves = old?.key === one && { way: props.way, gone: () => setOld(undefined) }
        return leaves ? cloneElement(old, leaves) : null
      })}

      <Bar name={bar} gone={bar === 'picked' ? undefined : hush} again={said}>
        {bar === 'picked' ? (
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
        ) : (
          said && (
            <>
              <span className="bar-text">
                {said.before.length > 1 ? <Roll n={said.before.length} /> : 'Mail'}
                {`${said.before.length > 1 ? ' mails' : ''} ${said.text}`}
              </span>
              <button type="button" className="tab" onClick={undo}>
                <Sign name="undo" size={16} />
                Undo
              </button>
            </>
          )
        )}
      </Bar>

      <Tip />
      {asked && (
        <Menu
          key={`${asked.at.left} ${asked.at.top}`}
          label="Mail"
          at={asked.at}
          content={mailMenu({
            mails: mails.filter((mail) => asked.ids.includes(mail.id)),
            act: (what) => act(what, asked.ids),
            set: (patch, text) => set(asked.ids, patch, text),
          })}
          onClose={() => setAsked(undefined)}
        />
      )}
    </div>
  )
}

type SheetProps = {
  box: { current: HTMLDivElement | null }
  view: string
  way: Way
  label: string
  at: string | undefined
  picking: boolean
  onClick: (e: MouseEvent) => void
  onContextMenu: (e: MouseEvent) => void
  /** It is the last one and on its way out. Called once it can be taken off the page. */
  gone?: () => void
  children: ReactNode
}

/** What scrolls. Every mailbox gets its own. */
function Sheet(props: SheetProps) {
  const { box, view, way, gone } = props
  const own = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = own.current!
    if (gone) return goes(list, way, gone)
    box.current = list
    if (tops.has(view)) list.scrollTop = tops.get(view)!
    // The very first one is just there when the page opens.
    if (tops.size) comes(list, way)
    return () => {
      // What was found is something else every time.
      tops.set(props.label === 'Found' ? '' : view, list.scrollTop)
    }
  }, [!gone])
  return (
    <div
      ref={own}
      className={gone ? 'list list-gone' : 'list'}
      inert={!!gone}
      role="listbox"
      aria-label={props.label}
      aria-multiselectable
      aria-activedescendant={props.at && `mail-${props.at}`}
      tabIndex={0}
      data-picking={props.picking || undefined}
      onClick={props.onClick}
      onContextMenu={props.onContextMenu}
      onPointerMove={(e) => delete e.currentTarget.dataset.keys}
      onMouseDown={(e) => e.shiftKey && e.preventDefault()}
    >
      {props.children}
    </div>
  )
}

/** Looks where every mail stands right before something changes, and lets them glide afterwards. */
class Moves extends Component<{ of: Mail[]; calm: boolean; children: ReactNode }> {
  sheet = createRef<HTMLDivElement>()
  override getSnapshotBeforeUpdate(was: { of: Mail[] }) {
    return was.of === this.props.of || this.props.calm ? null : stand(this.sheet.current!)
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
}) {
  const { mail, words } = props
  const mine = mail.place === 'sent' || mail.place === 'drafts'
  const site = siteOf(mail)
  const [file, ...more] = mail.files
  // The buttons come with the mouse. Until then they would only cost time. It has to move for that:
  // a mail can also come to lie below a mouse that stands still.
  const [near, setNear] = useState(false)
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
        {hasLogo(site) && <Logo site={site} />}
        <span className="mail-dot" role="img" aria-label="Unread" aria-hidden={!mail.unread} />
        <span className="mail-box" />
      </span>
      <span className="mail-who">
        <span>
          {mine && mail.who && <i>To </i>}
          <Marked text={mail.who || 'No recipient'} words={words} />
        </span>
        {mail.count > 1 && <small className="mail-count">{mail.count}</small>}
      </span>
      <span className="mail-what">
        <b>
          <Marked text={mail.subject || 'No subject'} words={words} />
        </b>
        <span>
          <Marked text={mail.text} words={words} />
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
            key={DOES[what].key}
            type="button"
            tabIndex={-1}
            className="tab only-icon"
            data-do={what}
            data-tip={DOES[what].label}
            data-key={DOES[what].key}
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
