import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from 'react'
import type { Draft, Settings, Sort, ThreadRow, View } from '../shared/types.ts'
import { eras } from '../shared/eras.ts'
import { Avatar } from './Avatar.tsx'
import { AddressLine } from './AddressPane.tsx'
import { AwayLine } from './Away.tsx'
import { Clear } from './Clear.tsx'
import { Blank } from './Blank.tsx'
import { compose, openDraft } from './compose.ts'
import { engine } from './engine.ts'
import { leaveSelected, leaveSender } from './leave.ts'
import { LeaveMenu } from './LeaveMenu.tsx'
import { nameLists, type NamedList } from './listNames.ts'
import { Subscriptions } from './Subscriptions.tsx'
import { FolderTag } from './Folders.tsx'
import { LabelTag } from './Labels.tsx'
import { FIRST_DAY, TITLES, ago, count, nameOf, short, time, when } from './format.ts'
import { briefly } from './groups.ts'
import { Icon } from './icons.tsx'
import { Trouble } from './Header.tsx'
import { rowLeaves, useShift } from './motion.tsx'
import { addresses, iconOfView, viewName } from './boxes.ts'
import { usePaint } from './paint.ts'
import {
  CATEGORIES,
  act,
  expect,
  finish,
  fail,
  get,
  goView,
  keepPlace,
  mute,
  openLabel,
  openMove,
  openOwn,
  openRow,
  placeOf,
  reachEnd,
  set,
  snooze,
  toggleSelect,
  useAccount,
  useApp,
} from './store.ts'
import { IconButton, Menu, WhenMenu } from './ui.tsx'
import { WhoHead, WhoMenu } from './Who.tsx'

const ROW = 40
const HEAD = 36
const OVERSCAN = 8

type Plan = {
  tops: number[]
  names: string[]
  heads: { top: number; name: string; key: string }[]
  height: number
}

const letter = (text: string) => {
  const first = text
    .replace(/^To /, '')
    .normalize('NFD')
    .match(/[\p{L}\p{N}]/u)?.[0]
  return first && /\p{L}/u.test(first) ? first.toUpperCase() : '#'
}

const HIGH = 'High priority'
const LOW = 'Waiting for your answer'

function naming(sort: Sort | 'needs'): (row: ThreadRow) => string {
  switch (sort) {
    case 'needs':
      return (row) => (row.task?.high ? HIGH : LOW)
    case 'unread':
      return (row) => (row.unread ? 'Unread' : 'Read')
    case 'starred':
      return (row) => (row.starred ? 'Starred' : 'Everything else')
    case 'files':
      return (row) => (row.attachments ? 'With files' : 'Without files')
    case 'sender':
      return (row) => letter(row.sender)
    case 'subject':
      return (row) => letter(row.subject)
    default: {
      const era = eras(FIRST_DAY)
      return (row) => era(row.date)
    }
  }
}

export const brief = (text: string, preview: Settings['preview']) => {
  if (preview === 'off') return ''
  if (preview === 'long' || text.length <= 44) return text
  const cut = text.slice(0, 44)
  return `${cut.slice(0, Math.max(24, cut.lastIndexOf(' '))).replace(/[\s,;:.–-]+$/, '')}…`
}

/** Why a mail is on “Needs you”, in one line. */
const reason = ({ task }: ThreadRow) =>
  task?.kind === 'follow' ? `No answer for ${ago(task.since)}` : (task?.why ?? '')

function plan(rows: ThreadRow[], grouped: boolean, sort: Sort | 'needs'): Plan {
  const era = naming(sort)
  const out: Plan = { tops: [], names: [], heads: [], height: 0 }
  for (const row of rows) {
    const name = grouped ? era(row) : ''
    if (name !== (out.names.at(-1) ?? '')) {
      const times = out.heads.filter((one) => one.name === name).length
      out.heads.push({ top: out.height, name, key: `${name} ${times}` })
      out.height += HEAD
    }
    out.names.push(name)
    out.tops.push(out.height)
    out.height += ROW
  }
  return out
}

function indexAt({ tops }: Plan, y: number) {
  let low = 0
  let high = tops.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if ((tops[middle] ?? 0) + ROW > y) high = middle
    else low = middle + 1
  }
  return Math.max(0, low)
}

function useToday() {
  const [today, setToday] = useState(() => new Date().toDateString())
  useEffect(() => {
    const look = () => setToday(new Date().toDateString())
    const timer = setInterval(look, 60_000)
    return () => clearInterval(timer)
  }, [])
  return today
}

function useArrivals(rows: ThreadRow[], shown: string) {
  const seen = useRef({ rows, shown, still: true })
  const arriving = useRef(new Map<string, number>())
  const old = seen.current
  if (old.rows !== rows || old.shown !== shown) {
    let calm = true
    if (old.shown !== shown) {
      arriving.current.clear()
    } else if (!shown.endsWith(' search')) {
      const had = new Set(old.rows.map((row) => row.id))
      const fresh = rows.filter((row) => !had.has(row.id))
      calm = fresh.length > 6
      if (!calm) for (const row of fresh) arriving.current.set(row.id, 60)
    }
    seen.current = { rows, shown, still: calm }
  }
  useEffect(() => {
    const timer = setTimeout(() => arriving.current.clear(), 700)
    return () => clearTimeout(timer)
  }, [rows, shown])
  return { arriving: arriving.current, calm: seen.current.still }
}

/** Only drawn again when something about this mail changed, so scrolling stays light. */
const Row = memo(function Row({
  row,
  index,
  top,
  clock,
  wait,
  current,
  asking,
  picked,
  picking,
  join,
  plain,
  inside,
  labeled,
  preview,
  from,
  onSnooze,
  onMenu,
}: {
  row: ThreadRow
  index: number
  top: number
  clock: boolean
  wait: number | undefined
  current: boolean
  /** Its snooze menu is open. */
  asking: boolean
  picked: boolean
  picking: boolean
  join: string
  plain: boolean
  inside: number
  labeled: number
  preview: Settings['preview']
  from: string
  onSnooze(anchor: HTMLElement, id: string): void
  onMenu(event: MouseEvent, id: string): void
}) {
  const box = useRef<HTMLDivElement>(null)
  /** The buttons come with the pointer or the focus. Until then they would only cost time. */
  const [near, setNear] = useState(false)
  const come = () => near || setNear(true)
  useLayoutEffect(() => {
    const it = box.current
    const { shown } = get()
    return () => {
      const now = get()
      if (!it || now.shown !== shown || shown.endsWith(' search')) return
      if (now.route.name !== 'list' || now.page.rows.some((one) => one.id === row.id)) return
      rowLeaves(it)
    }
  }, [row.id])
  const stop =
    (run: (event: MouseEvent<HTMLButtonElement>) => void) =>
    (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation()
      run(event)
    }
  return (
    <div
      ref={box}
      role="row"
      className="row"
      data-mail={row.id}
      style={{
        transform: `translateY(${top}px)`,
        ...(wait === undefined ? {} : { animationDelay: `${wait}ms` }),
      }}
      data-enter={wait === undefined ? undefined : ''}
      data-unread={row.unread || undefined}
      data-current={current || undefined}
      data-asking={asking || undefined}
      data-picked={picked || undefined}
      data-join={join || undefined}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey) toggleSelect(row.id)
        else if (event.shiftKey) toggleSelect(row.id, true)
        else openRow(index)
      }}
      onContextMenu={(event) => onMenu(event, row.id)}
      onPointerEnter={come}
      onFocus={come}
    >
      <button
        type="button"
        className="lead"
        aria-label={picked ? 'Deselect' : 'Select'}
        data-picking={picking || undefined}
        onClick={stop((event) => toggleSelect(row.id, event.shiftKey))}
      >
        {row.verdict === 'ok' && <Avatar site={row.logo} size={20} />}
        {row.unread && <i className="dot" role="img" aria-label="Unread" />}
        <i className={picked ? 'tick on' : 'tick'}>
          {picked && <Icon name="check" size={12} bold />}
        </i>
      </button>
      <span className="sender" {...(row.mine ? {} : { 'data-tip': row.address })}>
        <span className="name">{plain && !row.mine ? row.address : row.sender}</span>
        {row.verdict !== 'ok' && (
          <i className="wary" data-kind={row.verdict}>
            <Icon name="shield-alert" size={16} />
          </i>
        )}
      </span>
      <span className="line">
        <span className="subject">{row.subject}</span>
        {row.count > 1 && <span className="count">{row.count}</span>}
        <span className="snippet" data-late={row.task?.kind === 'follow' || undefined}>
          {reason(row) || brief(row.snippet, preview)}
        </span>
      </span>
      <span className="tags">
        {row.label > 0 && row.label !== labeled && <LabelTag id={row.label} />}
        {row.folder > 0 && row.folder !== inside && <FolderTag id={row.folder} />}
      </span>
      {from && <span className="from">{from}</span>}
      <span className="clip">
        {row.attachments && <Icon name="paperclip" size={16} />}
        {row.starred && <Icon name="star" size={16} className="starred" />}
      </span>
      <time>{row.snoozed ? short(row.snoozed) : clock ? time(row.date) : short(row.date)}</time>
      {(near || current) && (
        <span className="quick">
          {row.task ? (
            <IconButton
              icon="check-circle"
              label="Done  D"
              onClick={stop(() => void finish([row.id]))}
            />
          ) : (
            <IconButton
              icon={row.unread ? 'check-circle' : 'mail-unread'}
              label={row.unread ? 'Mark as read  U' : 'Mark as unread  U'}
              onClick={stop(() => void act(row.unread ? 'read' : 'unread', [row.id]))}
            />
          )}
          <IconButton
            icon="archive"
            label="Archive  E"
            onClick={stop(() => void act('archive', [row.id]))}
          />
          <IconButton
            icon="clock"
            label="Snooze  H"
            aria-expanded={asking}
            onClick={stop((event) => onSnooze(event.currentTarget, row.id))}
          />
          <IconButton
            icon="trash"
            label="Trash  #"
            onClick={stop(() => void act('trash', [row.id]))}
          />
        </span>
      )}
    </div>
  )
})

function DraftRow({ draft }: { draft: Draft }) {
  const to = [...draft.to, ...draft.cc, ...draft.bcc].map(nameOf).join(', ')
  const text = new DOMParser().parseFromString(draft.html, 'text/html').body.textContent
  return (
    <div
      role="row"
      tabIndex={0}
      className="row still"
      onClick={() => void openDraft(draft.id, true)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') void openDraft(draft.id, true)
      }}
    >
      <span className="lead">
        {draft.state === 'failed' ? (
          <Icon name="alert-circle" size={16} className="failed" />
        ) : draft.state === 'scheduled' ? (
          <Icon name="schedule" size={16} />
        ) : null}
      </span>
      <span className="sender">
        <span className="name">{to || 'No one yet'}</span>
      </span>
      <span className="line">
        <span className="subject">{draft.subject || 'No subject'}</span>
        <span className="snippet">
          {draft.state === 'failed'
            ? draft.error
            : draft.state === 'scheduled'
              ? `Sends ${when(draft.sendAt)}`
              : text}
        </span>
      </span>
      <span className="tags" />
      <span className="clip">{draft.files.length > 0 && <Icon name="paperclip" size={16} />}</span>
      <time>{short(draft.updated)}</time>
    </div>
  )
}

type Words = { title: string; text: string | [string, string, string] }

function blank(view: View, name: string): Words {
  switch (view.kind) {
    case 'category':
      return {
        title: `No mail in ${name}`,
        text: 'New mail shows up here by itself.',
      }
    case 'starred':
      return { title: 'No starred mail', text: ['Press', 'S', 'to star a mail.'] }
    case 'snoozed':
      return {
        title: 'No snoozed mail',
        text: ['Press', 'H', 'to hide a mail until later.'],
      }
    case 'lists':
      return { title: 'No newsletters', text: '' }
    case 'custom':
      return { title: `No mail in ${name}`, text: '' }
    case 'needs':
      return { title: 'Nothing needs you', text: 'Questions and unanswered mail show up here.' }
    case 'label':
      return { title: `No mail in ${name}`, text: ['Press', 'L', 'on a mail to label it.'] }
    case 'folder':
      return {
        title: `No mail in ${name}`,
        text: ['Press', 'V', 'on a mail to move it here.'],
      }
    case 'search':
      return { title: 'No results', text: 'Try fewer or shorter words.' }
    case 'role':
      switch (view.role) {
        case 'inbox':
          return {
            title: 'Your inbox is empty',
            text: 'New mail shows up here by itself.',
          }
        case 'drafts':
          return { title: 'No drafts', text: 'Unsent mail is saved here.' }
        case 'junk':
          return { title: 'No spam', text: 'Suspicious mail lands here.' }
        case 'trash':
          return { title: 'Trash is empty', text: '' }
        case 'sent':
          return { title: 'No sent mail', text: '' }
        case 'archive':
          return {
            title: 'No archived mail',
            text: ['Press', 'E', 'to archive a mail.'],
          }
      }
  }
}

function Empty() {
  const account = useAccount()
  const view = useApp((s) => s.view)
  const counts = useApp((s) => s.counts)
  const more = useApp((s) => s.page.more)
  const busy = useApp((s) =>
    s.accounts.some(
      (one) =>
        (!s.accountId || one.id === s.accountId) &&
        one.fresh &&
        (one.state === 'connecting' || one.state === 'syncing'),
    ),
  )
  if (busy || (view.kind === 'folder' && more))
    return (
      <div className="ghosts" aria-label="Getting your mail" role="status">
        {Array.from({ length: 12 }, (_, n) => (
          <div key={n} className="ghost-row" style={{ '--n': n } as CSSProperties}>
            <i />
            <i style={{ width: 60 + ((n * 37) % 60) }} />
            <i style={{ width: `${34 + ((n * 23) % 44)}%` }} />
          </div>
        ))}
        <p>
          <span className="sheen">Getting your mail</span>
        </p>
      </div>
    )
  const { title, text } = blank(view, viewName(view, account?.folders ?? []))
  const next =
    view.kind === 'category'
      ? CATEGORIES.find((one) => one !== view.category && counts[one] > 0)
      : undefined
  const drafts = view.kind === 'role' && (view.role === 'drafts' || view.role === 'sent')
  return (
    <Blank title={title} icon={iconOfView(view)}>
      {text && (
        <p>
          {typeof text === 'string' ? (
            text
          ) : (
            <>
              {text[0]} <kbd>{text[1]}</kbd> {text[2]}
            </>
          )}
        </p>
      )}
      {next && (
        <button
          type="button"
          className="soft-button"
          onClick={() => goView({ kind: 'category', category: next })}
        >
          {TITLES[next]} <small>{count(counts[next])}</small>
        </button>
      )}
      {drafts && (
        <button type="button" className="soft-button" onClick={() => compose()}>
          New message
        </button>
      )}
    </Blank>
  )
}

export function List() {
  const page = useApp((s) => s.page)
  const shown = useApp((s) => s.shown)
  const cursor = useApp((s) => s.cursor)
  const reveal = useApp((s) => s.reveal)
  const selected = useApp((s) => s.selected)
  const view = useApp((s) => s.view)
  const all = useApp((s) => s.drafts)
  const scroller = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState({ from: 0, to: 40 })
  const [snoozing, setSnoozing] = useState<{ anchor: HTMLElement; id: string } | null>(null)
  const [menu, setMenu] = useState<{
    x: number
    y: number
    id: string
    selection: ReadonlySet<string>
    lists?: NamedList[]
    chooseLists?: boolean
    sender?: boolean
  } | null>(null)
  const drafts = view.kind === 'role' && view.role === 'drafts' ? all : []
  useShift(scroller, drafts.map((one) => one.id).join(), shown)
  const rows = page.rows
  const query = view.kind === 'search' ? view.query : ''
  const { arriving, calm } = useArrivals(rows, shown)
  const plain = useApp((s) => s.settings?.senders === 'address')
  const logos = useApp((s) => s.settings?.logos !== false)
  const today = useToday()
  const headings = useApp((s) => s.settings?.headings !== false)
  const needs = view.kind === 'needs'
  const grouped = needs || (headings && view.kind !== 'search' && view.kind !== 'snoozed')
  const sorted = useApp((s) => s.sorted)
  const sort = needs ? 'needs' : sorted
  const preview = useApp((s) => s.settings?.preview ?? 'short')
  const every = useApp((s) => !s.accountId)
  const accounts = useApp((s) => s.accounts)
  const names = useMemo(() => addresses(every ? accounts : []), [every, accounts])
  const lay = useMemo(() => plan(rows, grouped, sort), [rows, grouped, sort, today])
  const rowAt = useRef<(y: number) => number>(() => 0)
  rowAt.current = (y) => indexAt(lay, y)
  const paint = usePaint(scroller, rowAt)

  const measure = () => {
    const it = scroller.current
    if (!it) return
    if (get().shown === shown) keepPlace(shown, it.scrollTop)
    const from = Math.max(0, indexAt(lay, it.scrollTop) - OVERSCAN)
    const to = indexAt(lay, it.scrollTop + it.clientHeight) + 1 + OVERSCAN
    setRange((old) => (old.from === from && old.to === to ? old : { from, to }))
    if (it.scrollTop + it.clientHeight > it.scrollHeight - 600) void reachEnd()
  }

  useLayoutEffect(() => {
    const it = scroller.current
    if (!it) return
    it.scrollTop = placeOf(shown)
    measure()
  }, [shown, query])

  useEffect(() => {
    measure()
    const it = scroller.current
    if (!it) return
    const watch = new ResizeObserver(measure)
    watch.observe(it)
    return () => watch.disconnect()
  }, [lay, page.more])

  useEffect(() => {
    const it = scroller.current
    if (!it || cursor < 0) return
    const top = lay.tops[cursor] ?? 0
    const first = lay.names[cursor] !== lay.names[cursor - 1]
    if (top - (first ? HEAD : 0) < it.scrollTop) it.scrollTop = top - (first ? HEAD : 0)
    else if (top + ROW > it.scrollTop + it.clientHeight - 12)
      it.scrollTop = top + ROW - it.clientHeight + 12
  }, [reveal])

  const joined = (index: number) => {
    const id = rows[index]?.id ?? ''
    if (selected.size < 2 || !selected.has(id)) return ''
    const beside = (other: number) =>
      selected.has(rows[other]?.id ?? '') && lay.names[other] === lay.names[index]
    return [beside(index - 1) && 'up', beside(index + 1) && 'down'].filter(Boolean).join(' ')
  }
  const junk = view.kind === 'role' && view.role === 'junk'
  const chosen = menu && menu.selection === selected && rows.find((row) => row.id === menu.id)
  const who = chosen && !chosen.mine ? { name: chosen.sender, address: chosen.address } : null
  const openMenu = (event: MouseEvent, id: string) => {
    event.preventDefault()
    set({ cursor: rows.findIndex((one) => one.id === id) })
    const at = { x: event.clientX, y: event.clientY, id, selection: selected }
    setMenu(at)
    if (junk || selected.size < 2 || !selected.has(id)) return
    void engine.listsToLeave([...selected]).then((found) => {
      const lists = nameLists(found, addresses(accounts))
      setMenu((current) => (current === at ? { ...at, lists } : current))
    }, fail)
  }
  const latest = useRef(openMenu)
  latest.current = openMenu
  const onMenu = useCallback((event: MouseEvent, id: string) => latest.current(event, id), [])
  const onSnooze = useCallback((anchor: HTMLElement, id: string) => setSnoozing({ anchor, id }), [])
  const lists = menu?.lists ?? []
  const multiple = chosen && selected.size > 1 && selected.has(chosen.id)
  const picked = multiple ? [...selected] : chosen ? [chosen.id] : []
  const trash = view.kind === 'role' && view.role === 'trash'
  return (
    <>
      <section className="pane">
        <Trouble />
        <AddressLine />
        <AwayLine />
        <Clear />
        <div className="list" ref={scroller} onScroll={measure} role="grid" aria-label="Messages">
          {drafts.map((draft) => (
            <DraftRow key={draft.id} draft={draft} />
          ))}
          {rows.length ? (
            <div
              key={shown}
              className="rows"
              data-still={calm || undefined}
              data-bare={!logos || undefined}
              data-every={every || undefined}
              style={{ height: lay.height }}
              onPointerDown={paint}
            >
              {lay.heads
                .filter(
                  ({ top }) =>
                    top >= (lay.tops[range.from] ?? 0) - HEAD &&
                    top <= (lay.tops[range.to] ?? lay.height),
                )
                .map(({ top, name, key }) => (
                  <div
                    key={key}
                    role="row"
                    className="era"
                    data-mail={key}
                    style={{ transform: `translateY(${top}px)` }}
                  >
                    {name}
                  </div>
                ))}
              {rows.slice(range.from, range.to).map((row, offset) => (
                <Row
                  key={row.id}
                  row={row}
                  index={range.from + offset}
                  top={lay.tops[range.from + offset] ?? 0}
                  clock={lay.names[range.from + offset] === 'Yesterday'}
                  wait={arriving.get(row.id)}
                  current={range.from + offset === cursor}
                  asking={snoozing?.id === row.id}
                  picked={selected.has(row.id)}
                  picking={selected.size > 0}
                  join={joined(range.from + offset)}
                  plain={plain}
                  inside={view.kind === 'folder' ? view.id : 0}
                  labeled={view.kind === 'label' ? view.id : 0}
                  preview={preview}
                  from={names.get(row.accountId) ?? ''}
                  onSnooze={onSnooze}
                  onMenu={onMenu}
                />
              ))}
            </div>
          ) : view.kind === 'lists' ? (
            <Subscriptions />
          ) : drafts.length || !shown ? null : (
            <Empty />
          )}
        </div>
      </section>
      {snoozing && (
        <WhenMenu
          title="Snooze until"
          anchor={snoozing.anchor}
          onClose={() => setSnoozing(null)}
          onPick={(at) => void snooze(at, [snoozing.id])}
        />
      )}
      {menu?.chooseLists && chosen && (
        <LeaveMenu anchor={menu} lists={lists} onClose={() => setMenu(null)} />
      )}
      {menu?.sender && chosen && who && (
        <WhoMenu
          who={who}
          site={chosen.logo}
          anchor={menu}
          accountId={chosen.accountId}
          category={chosen.category}
          onClose={() => setMenu(null)}
        />
      )}
      {menu && !menu.chooseLists && !menu.sender && chosen && (
        <Menu
          anchor={menu}
          onClose={() => setMenu(null)}
          {...(multiple
            ? { head: <p className="menu-title picked">{selected.size} mails</p> }
            : who
              ? { head: <WhoHead who={who} site={chosen.logo} /> }
              : {})}
          items={[
            {
              label: 'Archive',
              icon: 'archive',
              hint: 'E',
              run: () => void act('archive', picked),
            },
            {
              label: 'Move to a folder…',
              icon: 'folder',
              hint: 'V',
              run: () => openMove({ x: menu.x, y: menu.y }, picked),
            },
            {
              label: 'Label…',
              icon: 'tag',
              hint: 'L',
              run: () => openLabel({ x: menu.x, y: menu.y }, picked),
            },
            ...(chosen.task
              ? [
                  {
                    label: 'Done',
                    icon: 'check' as const,
                    hint: 'D',
                    run: () => void finish(picked),
                  },
                ]
              : []),
            ...(chosen.task?.kind === 'follow'
              ? [
                  {
                    label: 'Stop waiting for an answer',
                    icon: 'x-circle' as const,
                    run: () => void expect(chosen.id, -1),
                  },
                ]
              : []),
            {
              label: chosen.unread ? 'Mark as read' : 'Mark as unread',
              icon: chosen.unread ? 'check-circle' : 'mail-unread',
              hint: 'U',
              run: () => void act(chosen.unread ? 'read' : 'unread', picked),
            },
            {
              label: chosen.starred ? 'Remove star' : 'Star',
              icon: 'star',
              hint: 'S',
              run: () => void act(chosen.starred ? 'unstar' : 'star', picked),
            },
            ...(multiple
              ? []
              : [
                  {
                    label: 'Open in its own window',
                    icon: 'window' as const,
                    hint: '⇧O',
                    run: () => openOwn(chosen.id),
                  },
                ]),
            ...(chosen.snoozed
              ? [
                  {
                    label: 'Bring back now',
                    icon: 'clock' as const,
                    run: () => void snooze(0, picked),
                  },
                ]
              : []),
            'line',
            ...(who && !multiple
              ? [
                  {
                    label: `Mail from ${briefly(who)}…`,
                    icon: 'filter' as const,
                    run: () => setMenu({ ...menu, sender: true }),
                  },
                ]
              : []),
            ...(junk || trash
              ? []
              : [
                  {
                    label: 'Mute',
                    icon: 'bell-off' as const,
                    hint: 'M',
                    run: () => void mute(picked),
                  },
                ]),
            ...(lists.length
              ? [
                  {
                    label: 'Unsubscribe',
                    icon: 'mail-open' as const,
                    preventClickThrough: true,
                    submenu:
                      lists.length > 1
                        ? {
                            label: `Choose mailing lists (${lists.length} total)`,
                            additional: lists.length - 1,
                            open: () => setMenu({ ...menu, chooseLists: true }),
                          }
                        : undefined,
                    run: () => void leaveSelected(lists.map((one) => one.target)),
                  },
                ]
              : !multiple && who && !junk && chosen.list
                ? [
                    {
                      label: 'Unsubscribe',
                      icon: 'mail-open' as const,
                      run: () => void leaveSender(chosen.accountId, who.address, who.name),
                    },
                  ]
                : []),
            junk
              ? {
                  label: 'Not spam',
                  icon: 'shield-check' as const,
                  run: () => void act('inbox', picked),
                }
              : {
                  label: 'Spam',
                  icon: 'octagon' as const,
                  hint: '!',
                  run: () => void act('junk', picked),
                },
            {
              label: trash ? 'Delete for good' : 'Trash',
              icon: 'trash',
              hint: '#',
              danger: true,
              run: () => void act('trash', picked),
            },
          ]}
        />
      )}
    </>
  )
}
