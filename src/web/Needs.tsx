import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Shelves, Task, ThreadRow } from '../shared/types.ts'
import { age, ago, count, short } from './format.ts'
import { Icon } from './icons.tsx'
import { Fold, Glide, Shift, Trail } from './motion.tsx'
import {
  act,
  expect,
  finish,
  goView,
  openOwn,
  openThread,
  reopen,
  snooze,
  toggleNeeds,
  useApp,
} from './store.ts'
import { IconButton, Menu, WhenMenu } from './ui.tsx'

/** So many stand there before “Show more” when the mailboxes share the sidebar. */
const FIRST = 3
const FEW = 5

function useWide(width: number) {
  const [query] = useState(() => matchMedia(`(min-width: ${width}px)`))
  const [on, setOn] = useState(query.matches)
  useEffect(() => {
    const look = () => setOn(query.matches)
    look()
    query.addEventListener('change', look)
    return () => query.removeEventListener('change', look)
  }, [query])
  return on
}

/** Below this the sidebar only has icons. */
const useNames = () => useWide(821)

/** True while it stands above the mailboxes. */
export function useAbove() {
  const on = useApp((s) => !!s.settings?.needsSide && s.settings.layout === 'side')
  return useNames() && on
}

/** With the tabs on top, it gets a column of its own if a mail still fits next to it. */
export function useColumn() {
  const on = useApp((s) => !!s.settings?.needsSide && s.settings.layout !== 'side')
  const talking = useApp((s) => !!s.settings?.ai && s.settings.aiSide)
  const wide = useWide(900)
  const wider = useWide(1280)
  return on && wide && (wider || !talking)
}

function stateOf({ kind, high }: Task): [text: string, tone: string] {
  if (kind === 'follow') return ['No answer yet', 'orange']
  return high ? ['High priority', 'red'] : ['Waits for you', '']
}

const nameOf = (row: ThreadRow) =>
  (row.mine ? row.sender.replace(/^To /, '') : row.sender) || row.address

const useCurrent = (id: string) =>
  useApp((s) => s.route.name === 'thread' && s.route.id === id) || undefined

type Spot = { x: number; y: number }

function Card({ row }: { row: ThreadRow }) {
  const clock = useRef<HTMLSpanElement>(null)
  const [asking, setAsking] = useState(false)
  const [menu, setMenu] = useState<Spot | null>(null)
  const current = useCurrent(row.id)
  const { task } = row
  if (!task) return null
  const [text, tone] = stateOf(task)
  const says = task.why && task.kind === 'answer' ? `${text}: ${task.why}` : text
  const mine = task.kind !== 'answer'
  const later = mine ? 'Remind me later' : 'Snooze'
  const open = () => void openThread(row.id, row.accountId)
  const done = () => void finish([row.id])
  const keys = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase()
    if (event.ctrlKey || event.metaKey || event.altKey || (key !== 'd' && key !== 'h')) return
    event.preventDefault()
    event.stopPropagation()
    if (key === 'd') done()
    else setAsking(true)
  }
  return (
    <div
      className="need"
      data-shift={row.id}
      data-open={asking || undefined}
      aria-current={current}
      onKeyDown={keys}
      onContextMenu={(event: MouseEvent) => {
        event.preventDefault()
        setMenu({ x: event.clientX, y: event.clientY })
      }}
    >
      <button
        type="button"
        data-unread={row.unread || undefined}
        data-tip={says}
        aria-description={says}
        onClick={open}
      >
        <i data-color={tone || undefined} />
        <strong>{nameOf(row)}</strong>
        <time>{age(task.since)}</time>
        <span>{row.subject}</span>
      </button>
      <span className="need-tools" ref={clock}>
        <IconButton icon="check" label="Done  D" onClick={done} />
        <IconButton
          icon="clock"
          label={`${later}  H`}
          aria-expanded={asking}
          onClick={() => setAsking(!asking)}
        />
      </span>
      {asking && clock.current && (
        <WhenMenu
          title={mine ? 'Remind me' : 'Snooze until'}
          anchor={clock.current}
          onClose={() => setAsking(false)}
          onPick={(at) => void (mine ? expect(row.id, at) : snooze(at, [row.id]))}
        />
      )}
      {menu && (
        <Menu
          anchor={menu}
          onClose={() => setMenu(null)}
          items={[
            { label: 'Open', icon: 'mail-open', run: open },
            {
              label: 'Open in its own window',
              icon: 'window',
              run: () => openOwn(row.id),
            },
            'line',
            { label: 'Done', icon: 'check', hint: 'D', run: done },
            { label: later, icon: 'clock', hint: 'H', run: () => setAsking(true) },
            { label: 'Archive', icon: 'archive', run: () => void act('archive', [row.id]) },
          ]}
        />
      )}
    </div>
  )
}

type Back = { label: string; when(row: ThreadRow): string; run(row: ThreadRow): void }

const BACK: Record<Exclude<keyof Shelves, 'needs'>, Back & { title: string }> = {
  waits: {
    title: 'Waiting',
    label: 'Don’t wait',
    when: ({ task }) => (task ? short(task.until) : ''),
    run: (row) => void expect(row.id, -1),
  },
  snoozed: {
    title: 'Snoozed',
    label: 'Bring it back',
    when: (row) => short(row.snoozed),
    run: (row) => void snooze(0, [row.id]),
  },
  done: {
    title: 'Done',
    label: 'Not done',
    when: () => '',
    run: (row) => void reopen([row.id]),
  },
}

const TIPS: Record<keyof typeof BACK, (row: ThreadRow) => string> = {
  waits: ({ sender, task }) => `${sender}, no answer for ${ago(task?.since ?? 0)}`,
  snoozed: ({ sender }) => sender,
  done: ({ sender }) => sender,
}

function Put({ row, kind }: { row: ThreadRow; kind: keyof typeof BACK }) {
  const current = useCurrent(row.id)
  const { label, when, run } = BACK[kind]
  return (
    <div className="side-row put" aria-current={current}>
      <button
        type="button"
        data-tip={TIPS[kind](row)}
        onClick={() => void openThread(row.id, row.accountId)}
      >
        <span>{row.subject}</span>
        <small>{when(row)}</small>
      </button>
      <IconButton icon={kind === 'waits' ? 'x' : 'undo'} label={label} onClick={() => run(row)} />
    </div>
  )
}

const unfolded = new Set<string>()

/** Says no and stays that way until it is turned, also after the sidebar was gone. */
function useKept(key: string) {
  const [on, setOn] = useState(unfolded.has(key))
  const turn = () => {
    if (on) unfolded.delete(key)
    else unfolded.add(key)
    setOn(!on)
  }
  return [on, turn] as const
}

function More({ on, rest, onClick }: { on: boolean; rest: number; onClick(): void }) {
  return (
    <button type="button" className="need-more" data-shift="more" onClick={onClick}>
      {on ? 'Show less' : `Show ${rest} more`}
    </button>
  )
}

function Shelf({ kind, rows }: { kind: keyof typeof BACK; rows: ThreadRow[] }) {
  const [open, turn] = useKept(kind)
  const [all, more] = useKept(`${kind} all`)
  const seen = all ? rows : rows.slice(0, FEW)
  return (
    <section data-shift={kind}>
      <header className="side-head">
        <button type="button" className="side-fold" aria-expanded={open} onClick={turn}>
          <span>{BACK[kind].title}</span>
          <Icon name="chevron-right" size={12} />
          <small>{count(rows.length)}</small>
        </button>
      </header>
      <Fold open={open}>
        <Shift className="side-list" now={seen.map((row) => row.id).join()} page={all}>
          <Glide jump />
          <Trail />
          {seen.map((row) => (
            <Put key={row.id} row={row} kind={kind} />
          ))}
          {rows.length > FEW && <More on={all} rest={rows.length - FEW} onClick={more} />}
        </Shift>
      </Fold>
    </section>
  )
}

/** What needs you comes first. What can wait is folded away below. */
export function Needs({ alone }: { alone?: boolean }) {
  const shelves = useApp((s) => s.shelves)
  const total = useApp((s) => s.counts.unread['needs'] ?? 0)
  const here = useApp((s) => s.view.kind === 'needs' && s.route.name !== 'add')
  const [all, more] = useKept('needs all')
  if (!shelves) return null
  const { needs } = shelves
  const cards = all || alone ? needs : needs.slice(0, FIRST)
  const kinds = (['waits', 'snoozed', 'done'] as const).filter((one) => shelves[one].length)
  return (
    <Shift
      className="needs"
      aria-label="Needs you"
      now={[...cards.map((row) => row.id), needs.length > FIRST, ...kinds].join()}
    >
      <div className="side-list needs-head" data-shift="head">
        <Glide jump />
        <Trail />
        <button
          type="button"
          className="side-row"
          aria-current={here || undefined}
          onClick={() => goView({ kind: 'needs' })}
        >
          <Icon name="reply" size={16} />
          <span>Needs you</span>
          <small>{total > 0 && count(total)}</small>
        </button>
        <IconButton icon="x" label="Hide this" onClick={() => void toggleNeeds()} />
      </div>
      <div className="side-list">
        <Glide jump />
        <Trail />
        {cards.map((row) => (
          <Card key={row.id} row={row} />
        ))}
      </div>
      {!needs.length && (
        <p className="needs-none" data-shift="none">
          Nothing right now
        </p>
      )}
      {!alone && needs.length > FIRST && (
        <More on={all} rest={needs.length - FIRST} onClick={more} />
      )}
      {kinds.map((kind) => (
        <Shelf key={kind} kind={kind} rows={shelves[kind]} />
      ))}
    </Shift>
  )
}
