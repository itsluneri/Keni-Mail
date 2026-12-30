import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { replyNote } from '../shared/notes.ts'
import type { Attachment, Message, Thread, ThreadRow } from '../shared/types.ts'
import { splitQuote } from '../shared/quote.ts'
import { isCalendar } from '../shared/invite.ts'
import { endOf, lookOf, opens, runs } from '../shared/files.ts'
import { Avatar } from './Avatar.tsx'
import { Beside } from './Beside.tsx'
import { briefly } from './groups.ts'
import { WhoMenu } from './Who.tsx'
import { forward, reply } from './compose.ts'
import { hasLeft, leaveSender } from './leave.ts'
import { FolderTag } from './Folders.tsx'
import { FollowCard, Waiting } from './Follow.tsx'
import { suggest, useReady } from './Assist.tsx'
import { LabelTag } from './Labels.tsx'
import { alone, bridge, engine } from './engine.ts'
import { Frame, follow, point, useDark } from './Frame.tsx'
import { day, long, nameOf, short, size, time, when } from './format.ts'
import { prepare } from './html.ts'
import { Icon } from './icons.tsx'
import { GLIDE, Grow, Roll, Shift, still, Unfold, useShift, useTurned } from './motion.tsx'
import { InviteView, useInvite } from './Invite.tsx'
import { typing } from './menu.ts'
import { preview, saveFile } from './Preview.tsx'
import { printMail, unveiled } from './print.ts'
import {
  act,
  around,
  copy,
  erase,
  fail,
  finish,
  goList,
  goView,
  markUnread,
  mute,
  openLabel,
  openMove,
  openOwn,
  openThread,
  snooze,
  step,
  hideToast,
  toast,
  toggleStar,
  useApp,
} from './store.ts'
import { IconButton, Menu, WhenMenu, type MenuItem } from './ui.tsx'

const LINK =
  /(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'’])|((?<![\w.+-])[\w.+-]{1,64}@[\w-]+\.[\w.-]*\w)/g

/** Menus open somewhere else on the page, but their clicks come through here too. */
const within = (event: { currentTarget: Element; target: EventTarget }) =>
  event.currentTarget.contains(event.target as Node)

function Linked({ text }: { text: string }) {
  const out: ReactNode[] = []
  let at = 0
  for (const found of text.matchAll(LINK)) {
    if (out.length > 4000) break
    out.push(text.slice(at, found.index))
    const [whole, url] = found
    out.push(
      <a key={found.index} href={url ? whole : `mailto:${whole}`}>
        {whole}
      </a>,
    )
    at = found.index + whole.length
  }
  out.push(text.slice(at))
  return <>{out}</>
}

const NOTHING: Record<string, string> = {}

function Body({
  message,
  accountId,
  original,
  wary,
}: {
  message: Message
  accountId: number
  original: boolean
  wary: boolean
}) {
  const always = useApp((s) => s.settings?.images === 'always')
  const [quote, setQuote] = useState(false)
  const [allowed, setAllowed] = useState(false)
  const [inline, setInline] = useState(NOTHING)
  const embeds = /cid:/i.test(message.html)
  const show = () => {
    unveiled.add(message.id)
    setAllowed(true)
  }

  useEffect(() => {
    if (!embeds) return
    let live = true
    void engine.inline(message.id).then((found) => live && setInline(found))
    return () => {
      live = false
    }
  }, [embeds, message.id])

  const ready = useMemo(() => (message.html.trim() ? prepare(message.html) : null), [message.html])
  const text = useMemo(() => splitQuote(message.text.trim()), [message.text])
  const images = allowed || (!wary && (always || message.images))
  const quoted = ready ? !!ready.quote : !!text.quoted
  const turned = useTurned(quote)

  return (
    <>
      <Unfold open={ready?.kind === 'full' && ready.remote > 0 && !images}>
        <div className="images-off">
          <Icon name="image" size={16} />
          <span>Pictures are off</span>
          <button type="button" className="text-button strong" onClick={show}>
            Show
          </button>
          {!wary && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                show()
                void engine.trustImages(accountId, message.from.address)
              }}
            >
              Always for this sender
            </button>
          )}
        </div>
      </Unfold>
      {!message.loaded ? (
        <div className="body-ghost" role="status" aria-label="Getting this message">
          <i />
          <i />
          <i />
        </div>
      ) : ready?.kind === 'full' ? (
        <div className="sheet">
          <Grow when={!!turned}>
            <Frame
              content={ready}
              images={images}
              quote={quote}
              original={original}
              inline={inline}
              wary={wary}
            />
          </Grow>
        </div>
      ) : ready ? (
        <div
          className="prose"
          onClick={(event) => follow(event, wary)}
          onAuxClick={(event) => event.button === 1 && follow(event, wary)}
          onMouseOver={point}
        >
          <div dangerouslySetInnerHTML={{ __html: ready.body }} />
          <Unfold open={quote}>
            <div className="quoted" dangerouslySetInnerHTML={{ __html: ready.quote }} />
          </Unfold>
        </div>
      ) : (
        <div
          className="prose plain"
          onClick={(event) => follow(event, wary)}
          onAuxClick={(event) => event.button === 1 && follow(event, wary)}
          onMouseOver={point}
        >
          <Linked text={text.visible.trim() || 'This message is empty.'} />
          <Unfold open={quote}>
            <div className="quoted">
              <Linked text={text.quoted} />
            </div>
          </Unfold>
        </div>
      )}
      {quoted && (
        <button
          type="button"
          className="more"
          aria-label={quote ? 'Hide earlier text' : 'Show earlier text'}
          data-tip={quote ? 'Hide earlier text' : 'Show earlier text'}
          onClick={() => setQuote(!quote)}
        >
          <i />
          <i />
          <i />
        </button>
      )}
    </>
  )
}

function Warning({ thread, message }: { thread: Thread; message: Message }) {
  const junk = thread.role === 'junk'
  const danger = message.verdict === 'danger'
  const title = junk
    ? 'This is in Spam'
    : danger
      ? 'Be careful with this message'
      : message.verdict === 'spam'
        ? 'This looks like spam'
        : 'This could be spam'
  return (
    <Unfold open={junk || message.verdict !== 'ok'}>
      <div className="warning" data-danger={(danger && !junk) || undefined} role="alert">
        <Icon name="shield-alert" size={18} />
        <div>
          <strong>{title}</strong>
          {message.why.map((one) => (
            <p key={one}>{one}</p>
          ))}
          {junk && <p>Pictures are off, and links ask before they open.</p>}
        </div>
        <span>
          {!junk && (
            <button
              type="button"
              className="soft-button"
              onClick={() => void act('junk', [thread.id])}
            >
              Move to Spam
            </button>
          )}
          <button
            type="button"
            className="soft-button"
            onClick={() =>
              junk
                ? void act('inbox', [thread.id])
                : void engine.trustSender(thread.accountId, thread.id)
            }
          >
            {junk ? 'Not spam' : 'It’s fine'}
          </button>
        </span>
      </div>
    </Unfold>
  )
}

function Related({ thread }: { thread: Thread }) {
  const who = thread.messages.findLast((one) => !one.mine)?.from
  const address = who?.address ?? ''
  const [rows, setRows] = useState<ThreadRow[]>([])
  useEffect(() => {
    if (!address) return
    let live = true
    void engine
      .threads(thread.accountId, { kind: 'search', query: `from:${address}` }, 6)
      .then((page) => live && setRows(page.rows.filter((one) => one.id !== thread.id).slice(0, 4)))
    return () => {
      live = false
    }
  }, [address, thread.accountId, thread.id])
  if (!rows.length || !who || alone) return null
  return (
    <section className="related">
      <h2>
        <span>More from {nameOf(who)}</span>
        <button
          type="button"
          className="text-button"
          onClick={() => goView({ kind: 'search', query: `from:${address}` })}
        >
          See all
        </button>
      </h2>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          className="related-row"
          data-unread={row.unread || undefined}
          onClick={() => void openThread(row.id)}
        >
          <span className="line">
            <span className="subject">{row.subject}</span>
            <span className="snippet">{row.snippet}</span>
          </span>
          <time>{short(row.date)}</time>
        </button>
      ))}
    </section>
  )
}

function File({ file, files, wary }: { file: Attachment; files: Attachment[]; wary: boolean }) {
  const [busy, setBusy] = useState(false)
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await job()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }
  const save = () => run(() => saveFile(file))
  const look = lookOf(file.name)
  const open = () => (look ? preview(files, file) : void run(() => engine.openAttachment(file.id)))
  const start = () => {
    const end = endOf(file.name)
    if (!look && !opens(file.name))
      toast(
        runs(file.name)
          ? `.${end} files can run on your computer, so Keni Mail doesn’t open them`
          : `Keni Mail doesn’t open ${end ? `.${end} files` : 'files like this'} itself`,
        {
          label: 'Save anyway',
          run: () => {
            hideToast()
            void save()
          },
        },
      )
    else if (wary)
      toast('This mail looks suspicious. Open the file only if you expected it', {
        label: 'Open anyway',
        run: () => {
          hideToast()
          open()
        },
      })
    else open()
  }
  const end = endOf(file.name)
  const image = file.type.startsWith('image/')
  return (
    <div className="file" data-busy={busy || undefined}>
      <button type="button" className="file-open" data-tip={`Open ${file.name}`} onClick={start}>
        <Icon name={image ? 'image' : 'file-text'} size={16} />
        <span>{end ? file.name.slice(0, -end.length - 1) : file.name}</span>
        {end && <b>.{end}</b>}
        <small>{size(file.size)}</small>
      </button>
      <IconButton label={`Save ${file.name} to Downloads`} onClick={() => void save()}>
        <Icon name="arrow-down" size={16} />
      </IconButton>
    </div>
  )
}

function Leave({ message, accountId }: { message: Message; accountId: number }) {
  const [busy, setBusy] = useState(false)
  if (hasLeft(message.left, message.date)) return <span className="leave">Unsubscribed</span>
  const leave = async () => {
    setBusy(true)
    const { address, name } = message.from
    await leaveSender(accountId, address, name || address, message.id)
    setBusy(false)
  }
  return (
    <button
      type="button"
      className="text-button leave"
      disabled={busy}
      onClick={(event) => {
        event.stopPropagation()
        void leave()
      }}
    >
      {busy ? 'Unsubscribing' : 'Unsubscribe'}
    </button>
  )
}

const Card = memo(function Card({
  message,
  thread,
  open,
  last,
  order,
  original,
  list,
  onToggle,
  onMenu,
}: {
  message: Message
  thread: Thread
  original: boolean
  list: boolean
  open: boolean
  last: boolean
  order: number
  onToggle(id: number): void
  onMenu(event: MouseEvent, message: Message): void
}) {
  const invite = useInvite(message)
  const files = message.attachments.filter((one) => !one.inline && !(invite && isCalendar(one)))
  const wary = !message.mine && (thread.role === 'junk' || message.verdict !== 'ok')
  const name = message.mine ? 'Me' : nameOf(message.from)
  const [who, setWho] = useState<HTMLElement | null>(null)
  const today = new Date(message.date).toDateString() === new Date().toDateString()
  const box = useRef<HTMLDivElement>(null)
  const was = useRef(0)
  const turned = useTurned(open)

  useLayoutEffect(() => {
    const card = box.current?.firstElementChild
    if (!card || !was.current || still()) return
    card.animate([{ height: `${was.current}px` }, { height: open ? 'auto' : '44px' }], {
      duration: 320,
      easing: GLIDE,
    })
  }, [open])

  const toggle = () => {
    was.current = box.current?.offsetHeight ?? 0
    onToggle(message.id)
  }
  const wrap = (card: ReactNode) => (
    <div
      ref={box}
      className="turn"
      data-mine={message.mine || undefined}
      data-last={last || undefined}
      data-turned={turned}
      style={{ '--n': order } as CSSProperties}
    >
      {card}
    </div>
  )

  if (!open)
    return wrap(
      <button
        type="button"
        className={message.mine ? 'message shut mine' : 'message shut'}
        onClick={toggle}
      >
        {!wary && <Avatar site={message.logo} size={20} />}
        <span className="shut-name">{name}</span>
        <span className="shut-text">{message.snippet}</span>
        <time>{today ? time(message.date) : day(message.date)}</time>
      </button>,
    )
  const to = [...message.to, ...message.cc]
  return wrap(
    <article
      className={message.mine ? 'message mine' : 'message'}
      onContextMenu={(event) => {
        if (within(event) && !getSelection()?.toString()) onMenu(event, message)
      }}
    >
      <header
        onClick={(event) => {
          if (!last && within(event)) toggle()
        }}
      >
        {!wary && <Avatar site={message.logo} size={32} />}
        <span className="names">
          <button
            type="button"
            className="by"
            disabled={message.mine}
            aria-expanded={!!who}
            onClick={(event) => {
              event.stopPropagation()
              setWho(who ? null : event.currentTarget)
            }}
          >
            <strong>{name}</strong>
            {name !== message.from.address && (
              <span className="address">{message.from.address}</span>
            )}
          </button>
          {who && (
            <WhoMenu
              who={message.from}
              site={message.logo}
              anchor={who}
              accountId={thread.accountId}
              category={thread.category}
              onClose={() => setWho(null)}
            />
          )}
          <span className="to" data-tip={to.map((one) => one.address).join(', ')}>
            {to.length ? `to ${to.map((one) => one.address).join(', ')}` : ''}
          </span>
        </span>
        {list && <Leave message={message} accountId={thread.accountId} />}
        <time>{long(message.date)}</time>
        <span className="message-quick" onClick={(event) => event.stopPropagation()}>
          <IconButton icon="reply" label="Reply  R" onClick={() => reply(thread, false, message)} />
          <IconButton
            icon="forward"
            label="Forward  F"
            onClick={() => void forward(thread, message)}
          />
          <IconButton icon="more" label="More" onClick={(event) => onMenu(event, message)} />
        </span>
      </header>
      {!message.mine && <Warning thread={thread} message={message} />}
      {invite && <InviteView invite={invite} message={message} wary={wary} />}
      <Body message={message} accountId={thread.accountId} original={original} wary={wary} />
      {files.length > 0 && (
        <div className="files">
          {files.map((file) => (
            <File key={file.id} file={file} files={files} wary={wary} />
          ))}
        </div>
      )}
    </article>,
  )
})

export function ThreadView() {
  const thread = useApp((s) => s.thread)
  const rows = useApp((s) => s.page.rows)
  const total = useApp((s) => s.page.total)
  const before = useApp((s) => around(s).before)
  const after = useApp((s) => around(s).after)
  const suggesting = useApp((s) => !!s.suggesting)
  const ready = useReady(thread?.accountId)
  const [opened, setOpened] = useState<Record<number, boolean>>({})
  const [snoozing, setSnoozing] = useState(false)
  const [docked, setDocked] = useState(false)
  const moving = useApp((s) => !!s.moving)
  const labeling = useApp((s) => !!s.labeling)
  const [menu, setMenu] = useState<{
    at: HTMLElement | { x: number; y: number }
    message: Message
  } | null>(null)
  const [sender, setSender] = useState<typeof menu>(null)
  const [original, setOriginal] = useState<ReadonlySet<number>>(new Set())
  const dark = useDark()
  const clock = useRef<HTMLSpanElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const id = thread?.id
  useShift(heading, `${thread?.label} ${thread?.folder}`, id)
  const messages = useMemo(() => thread?.messages ?? [], [thread])
  const start = useRef<{ id: string; open: Set<number> }>({ id: '', open: new Set() })

  if (id && start.current.id !== id) {
    const open = new Set(messages.filter((one) => one.unread).map((one) => one.id))
    const last = messages.at(-1)
    const before = messages.at(-2)
    if (last) open.add(last.id)
    if (before?.mine) open.add(before.id)
    start.current = { id, open }
  }

  useEffect(() => {
    setOpened({})
    const it = scroller.current
    if (!it) return
    it.scrollTop = 0
    if (!typing(document.activeElement)) it.focus({ preventScroll: true })
  }, [id])

  if (!thread) return null
  const index = rows.findIndex((row) => row.id === thread.id)
  const last = messages.at(-1)
  const news = messages.findLast((one) => one.unsubscribe)
  const note = replyNote(messages.findLast((one) => !one.mine) === last ? last : undefined)
  const gone = thread.role === 'trash' || thread.role === 'junk'
  const menuFor = (one: Message): MenuItem[] => [
    { label: 'Reply to this', icon: 'reply', run: () => reply(thread, false, one) },
    { label: 'Forward this', icon: 'forward', run: () => void forward(thread, one) },
    {
      label: `Copy ${one.from.address}`,
      icon: 'at-sign',
      run: () => void copy(one.from.address, 'Address copied'),
    },
    {
      label: 'Mark as unread',
      icon: 'mail-unread',
      hint: 'U',
      run: () => void markUnread([thread.id]),
    },
    ...(dark && one.html
      ? [
          {
            label: original.has(one.id) ? 'Match dark mode' : 'Show original colors',
            icon: 'sun' as const,
            run: () =>
              setOriginal((old) => {
                const next = new Set(old)
                if (!next.delete(one.id)) next.add(one.id)
                return next
              }),
          },
        ]
      : []),
    'line',
    ...(alone
      ? []
      : [
          {
            label: 'Open in its own window',
            icon: 'window' as const,
            hint: '⇧O',
            run: () => openOwn(thread.id),
          },
        ]),
    ...(messages.length > 1
      ? [
          {
            label: 'Print this mail',
            icon: 'printer' as const,
            run: () => void printMail('print', thread, one),
          },
        ]
      : []),
    {
      label: messages.length > 1 ? 'Print everything' : 'Print',
      icon: 'printer',
      hint: bridge.platform === 'darwin' ? '⌘P' : 'Ctrl P',
      run: () => void printMail('print', thread),
    },
    { label: 'Save as PDF', icon: 'file-text', run: () => void printMail('pdf', thread) },
    ...(one.mine || gone
      ? []
      : [
          'line' as const,
          {
            label: `Mail from ${briefly(one.from)}…`,
            icon: 'filter' as const,
            run: () => menu && setSender({ at: menu.at, message: one }),
          },
          {
            label: thread.muted ? 'Stop muting' : 'Mute',
            icon: 'bell-off' as const,
            hint: 'M',
            run: () => void mute([thread.id]),
          },
          {
            label: 'Spam',
            icon: 'octagon' as const,
            hint: '!',
            danger: true,
            run: () => void act('junk', [thread.id]),
          },
        ]),
  ]
  return (
    <section className="pane reading" data-docked={docked || undefined}>
      {!alone && <Beside onDock={setDocked} />}
      <div className="mail-bar">
        <div>
          <div className="bar-left" hidden={!!alone}>
            <IconButton icon="arrow-left" label="Back  Esc" onClick={goList} />
            <IconButton
              icon="arrow-up"
              label="Previous  K"
              disabled={before < 0}
              onClick={() => step(-1)}
            />
            <IconButton
              icon="arrow-down"
              label="Next  J"
              disabled={after >= rows.length}
              onClick={() => step(1)}
            />
            {index >= 0 && (
              <span className="position">
                <Roll value={index + 1} text={String(index + 1)} /> of {total}
              </span>
            )}
          </div>
          <Shift
            className="bar-right"
            now={String(!!thread.task && thread.task.kind !== 'wait')}
            page={thread.id}
          >
            {thread.task && thread.task.kind !== 'wait' && (
              <IconButton
                icon="check-circle"
                label="Done, nothing left to do  D"
                onClick={() => void finish([thread.id])}
              />
            )}
            {gone || thread.role === 'archive' ? (
              <IconButton
                icon={thread.role === 'junk' ? 'shield-check' : 'inbox'}
                label={thread.role === 'junk' ? 'Not spam' : 'Move to Inbox'}
                onClick={() => void act('inbox', [thread.id])}
              />
            ) : (
              <IconButton
                icon="archive"
                label="Archive  E"
                onClick={() => void act('archive', [thread.id])}
              />
            )}
            <IconButton
              icon="folder"
              label="Move to a folder  V"
              data-move
              aria-expanded={moving}
              onClick={(event) => openMove(event.currentTarget, [thread.id])}
            />
            <IconButton
              icon="tag"
              label="Label  L"
              data-label
              aria-expanded={labeling}
              onClick={(event) => openLabel(event.currentTarget, [thread.id])}
            />
            <span ref={clock}>
              <IconButton
                icon="clock"
                label={thread.snoozed ? `Back ${when(thread.snoozed)}` : 'Snooze  H'}
                data-on={!!thread.snoozed || undefined}
                data-snooze
                onClick={() => setSnoozing(true)}
              />
            </span>
            <IconButton
              label={thread.starred ? 'Remove star  S' : 'Star  S'}
              onClick={() => void toggleStar([thread.id])}
            >
              <Icon name="star" className={thread.starred ? 'star' : undefined} />
            </IconButton>
            <IconButton
              icon="trash"
              label={gone ? 'Delete for good' : 'Trash  #'}
              onClick={() => (gone ? erase([thread.id]) : void act('trash', [thread.id]))}
            />
          </Shift>
        </div>
      </div>
      {snoozing && clock.current && (
        <WhenMenu
          title="Snooze until"
          anchor={clock.current}
          onClose={() => setSnoozing(false)}
          onPick={(at) => void snooze(at, [thread.id])}
          {...(thread.snoozed
            ? { extra: { label: 'Bring back now', run: () => void snooze(0, [thread.id]) } }
            : {})}
        />
      )}
      <div className="page" ref={scroller} tabIndex={-1}>
        <div key={thread.id} className="leaf">
          <div className="column thread">
            <h1 ref={heading}>
              {thread.subject}
              {thread.label > 0 && <LabelTag id={thread.label} link />}
              {thread.muted && (
                <button
                  type="button"
                  className="folder-tag label-tag"
                  data-tip="New answers skip the inbox. Click to stop that"
                  onClick={() => void mute([thread.id])}
                >
                  <span>Muted</span>
                </button>
              )}
              {thread.folder > 0 && !gone && <FolderTag id={thread.folder} open />}
            </h1>
            {messages.map((message, order) => (
              <Card
                key={message.id}
                message={message}
                thread={thread}
                original={original.has(message.id)}
                list={message === news && !gone}
                last={message === last}
                order={Math.min(order, 6)}
                open={opened[message.id] ?? start.current.open.has(message.id)}
                onToggle={(one) =>
                  setOpened((old) => ({
                    ...old,
                    [one]: !(old[one] ?? start.current.open.has(one)),
                  }))
                }
                onMenu={(event, one) => {
                  event.preventDefault()
                  const at =
                    event.type === 'click'
                      ? (event.currentTarget as HTMLElement)
                      : { x: event.clientX, y: event.clientY }
                  setMenu({ at, message: one })
                }}
              />
            ))}
            <FollowCard thread={thread} />
            <footer
              className="replies"
              data-mine={last?.mine || undefined}
              style={{ '--n': Math.min(messages.length - 1, 6) } as CSSProperties}
            >
              <button type="button" onClick={() => reply(thread, false)}>
                Reply <kbd>R</kbd>
              </button>
              <button type="button" onClick={() => reply(thread, true)}>
                Reply all <kbd>A</kbd>
              </button>
              <button type="button" onClick={() => void forward(thread)}>
                Forward <kbd>F</kbd>
              </button>
              <Unfold side open={ready && !last?.mine && !note}>
                <button
                  type="button"
                  data-busy={suggesting || undefined}
                  disabled={suggesting}
                  onClick={() => void suggest(thread)}
                >
                  {suggesting ? 'Writing' : 'Suggest a reply'} <kbd>I</kbd>
                </button>
              </Unfold>
              {note && <span className="replies-note">Replies aren’t read</span>}
              {last?.mine && !gone && thread.task?.kind !== 'follow' && <Waiting thread={thread} />}
            </footer>
            <Related key={thread.id} thread={thread} />
          </div>
        </div>
      </div>
      {menu && (
        <Menu anchor={menu.at} onClose={() => setMenu(null)} items={menuFor(menu.message)} />
      )}
      {sender && (
        <WhoMenu
          who={sender.message.from}
          site={sender.message.logo}
          anchor={sender.at}
          accountId={thread.accountId}
          category={thread.category}
          onClose={() => setSender(null)}
        />
      )}
    </section>
  )
}
