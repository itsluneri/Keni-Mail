import './write.css'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as Key,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { nameOf } from '../src/shared/domain.ts'
import { ADDRESS, people as parse, SIGNATURE, signatureHtml } from '../src/shared/draft.ts'
import { escapeHtml, textToHtml } from '../src/shared/escape.ts'
import type { ReplyNote } from '../src/shared/notes.ts'
import type { Address, Draft, DraftFile, Rewrite } from '../src/shared/types.ts'
import { cleanSimple } from '../src/web/html.ts'
import { insertPlain, near, pasteText, tidy, useMarks } from '../src/web/marks.ts'
import { looksLike, sizeOf } from './files.tsx'
import { match } from './match.tsx'
import { Glides, grow } from './glides.tsx'
import type { Said } from './list.tsx'
import { Choice } from './controls.tsx'
import { desk, openSettings } from './desk.ts'
import { deedOf } from './keymap.ts'
import { atButton, Menu, type At, type Content, type Item } from './menu.tsx'
import { laterMenu } from './menus.ts'
import { composerBounds, flyOut, openComposer, openSuggestions, resizeComposer } from './write-motion.ts'
import { FADE, LATE, MOVE, still } from './motion.ts'
import { REWRITES } from './rewrites.ts'
import { homeOf, nextId, senderOf, senders, settings } from './settings.ts'
import { Sign, type SignName } from './signs.tsx'
import { source } from './source.ts'
import { wordsOf } from './threads.ts'
import { VERSION } from './version.ts'

/** What somebody can ask for. A nudge is a reply that already says something. */
export type How = 'reply' | 'all' | 'forward' | 'new' | 'support' | 'nudge'

/** A mail that is being written, with what the page knows about it. The draft itself is the app's. */
export type Writing = {
  how: Exclude<How, 'nudge'>
  draft: Draft
  /** The one in the list that it answers. */
  mail?: string
  /** The one in Drafts that it is. */
  draftOf?: string
  /** Something one should know before sending it. */
  note?: ReplyNote | null
  /** The first version is from the AI. */
  ai?: boolean
}

const HOW: Record<Writing['how'], { label: string; icon: SignName }> = {
  reply: { label: 'Reply', icon: 'reply' },
  all: { label: 'Reply all', icon: 'users' },
  forward: { label: 'Forward', icon: 'forward' },
  new: { label: 'New mail', icon: 'write' },
  support: { label: 'Support', icon: 'help' },
}

/** Where questions about the app itself go. */
export const SUPPORT = { name: 'Keni Support', address: 'support@keni.app' }
/** What such a mail can be about, its subject, and what helps to know. */
export const TOPICS = [
  ['help', 'Help', 'Help with Keni Mail', 'What are you trying to do?'],
  ['problem', 'Problem', 'A problem in Keni Mail', 'What happened, and what did you expect?'],
  ['security', 'Security', 'Security in Keni Mail', 'What could somebody do with it, and how?'],
  ['idea', 'Idea', 'An idea for Keni Mail', 'What should Keni Mail be able to do?'],
  ['feedback', 'Feedback', 'Feedback on Keni Mail', 'What do you like, and what not?'],
] as const
const SYSTEM = `Keni Mail ${VERSION} on ${/Windows|Mac|Linux/.exec(navigator.userAgent)?.[0] ?? 'this computer'}`

/** Only the signature, or nothing at all. */
const isBlank = (html: string) =>
  !wordsOf(html) && !/<(img|li|blockquote|pre|hr|h[1-4])\b/i.test(html)
/** Nothing in it that would be missed. */
export const isEmpty = ({ html, files, subject, to, threadId }: Draft) =>
  isBlank(html) &&
  !files.some((one) => !one.path.startsWith('attachment:')) &&
  (!!threadId ||
    to[0]?.address === SUPPORT.address ||
    (!subject.replace(/^(re|fwd):.*/i, '').trim() && !to.length))

const MENTIONS = /\b(attached|attachments?|enclosed|im anhang|angehängt|anbei)\b/i
/** What somebody might have forgotten. */
function doubt(draft: Draft) {
  const text = wordsOf(draft.html)
  if (!draft.files.length && MENTIONS.test(text) && !draft.html.includes('<img'))
    return 'You mention a file, but none is attached'
  if (/_{3}/.test(text)) return 'There is still a gap ___ to fill in'
  if (!draft.subject.trim()) return 'This has no subject yet'
  return ''
}

/**
 * Where mails are written. It grows out of the bar at the bottom and folds back into it, so the mail one
 * answers stays readable above. White paper on a gray base with the tools, like the menus.
 */
export function Write(props: {
  writing: Writing
  /** On its way out. Called once it can be taken off the page. */
  gone?: (() => void) | undefined
  /** The same mail once more, for a forward out of a reply and so on. */
  again: (how: How) => Writing
  /** Told about every letter, so nothing gets lost. */
  keep: (draft: Draft) => void
  /** How much room it takes at the bottom. */
  tall: (px: number) => void
  send: (draft: Draft, at: number) => void
  close: () => void
  drop: (draft: Draft) => void
  say: (said: Said) => void
}) {
  const { writing, gone, say } = props
  const { mail } = writing
  const { ai, owners, templates } = settings.use()
  const mySenders = senders()
  const [how, setHow] = useState(writing.how)
  const [note, setNote] = useState(writing.note)
  const [draft, setDraft] = useState(writing.draft)
  // Copies get a line of their own once there are some, or somebody asks for it.
  const [copies, setCopies] = useState({ cc: draft.cc.length > 0, bcc: draft.bcc.length > 0 })
  const [titled, setTitled] = useState(how === 'new' || how === 'forward')
  const [blank, setBlank] = useState(() => isBlank(draft.html))
  const [quote, setQuote] = useState(how === 'forward')
  const [styling, setStyling] = useState(false)
  const [fresh, setFresh] = useState(!!writing.ai)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [expanded, setExpanded] = useState(false)
  // For support it helps to know which version it is. One sees that, and can leave it out.
  const [along, setAlong] = useState(true)
  const [menu, setMenu] = useState<{ kind: string; at: At; content: Content; away?: boolean }>()
  const box = useRef<HTMLElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const opening = useRef<Animation[]>([])
  const resizeFrom = useRef<ReturnType<typeof composerBounds> | null>(null)
  const resizing = useRef<Animation[]>([])
  useLayoutEffect(() => {
    const from = resizeFrom.current
    if (!from) return
    resizeFrom.current = null
    for (const run of resizing.current) run.cancel()
    resizing.current = resizeComposer(box.current!, from)
    const motion = resizing.current[0]
    if (motion) motion.onfinish = () => {
      if (box.current && !box.current.inert) props.tall(box.current.offsetHeight + 12)
    }
  }, [expanded])
  const latest = useRef(draft)
  useLayoutEffect(() => {
    latest.current = draft
    props.keep(draft)
  }, [draft])

  const change = (patch: Partial<Draft>) => setDraft((old) => ({ ...old, ...patch }))
  /** Somebody else gets it now. What was written stays. */
  const turn = (next: Writing['how']) => {
    const { draft: other, note } = props.again(next)
    const own = draft.files.filter((one) => !one.path.startsWith('attachment:'))
    change({ ...other, id: draft.id, html: draft.html, files: [...other.files, ...own] })
    setHow(next)
    setNote(note)
    setCopies({ ...copies, cc: other.cc.length > 0 })
    setTitled(next === 'forward')
    setQuote(next === 'forward')
    if (!other.to.length)
      requestAnimationFrame(() =>
        box.current?.querySelector('input')?.focus({ preventScroll: true }),
      )
  }
  const typed = () => {
    const html = tidy(editor.current!.innerHTML)
    setBlank(isBlank(html))
    setFresh(false)
    change({ html })
  }
  useMarks(editor, typed)

  // As long as it grows, the words of the bar lie on top of it, see bar.css.
  useLayoutEffect(() => {
    const it = editor.current!
    it.innerHTML = draft.html
    document.execCommand('defaultParagraphSeparator', false, 'div')
    if (!draft.to.length)
      return void box.current!.querySelector('input')?.focus({ preventScroll: true })
    it.focus({ preventScroll: true })
    if (isBlank(draft.html)) return void getSelection()?.collapse(it.firstElementChild ?? it, 0)
    // Something is there already, so it goes on behind that.
    const end = body()
    end.collapse(false)
    select(end)
  }, [])

  const sending = useRef(false)
  // Open from the bottom. A settled draft still folds back into the bar.
  useLayoutEffect(() => {
    const it = box.current!
    if (still()) return gone?.()
    if (!gone) {
      opening.current = openComposer(it)
      return
    }
    if (sending.current) return flyOut(it, gone)
    // Closed while it still opens, it goes back from where it is.
    const live = opening.current.some(run => run.playState === 'running') ? opening.current : []
    opening.current = []
    if (live.length) {
      for (const run of live) {
        run.effect!.updateTiming({ fill: 'both' })
        run.reverse()
      }
      void Promise.allSettled(live.map((run) => run.finished)).then(gone)
      return
    }
    const { offsetWidth: wide, offsetHeight: tall } = it
    const bar = it.parentElement!.querySelector<HTMLElement>('.bar-in:not([data-old])')
    const side = (wide - Math.min(bar?.offsetWidth ?? 42, wide)) / 2
    const way = (small: Keyframe, full: Keyframe) => [full, small]
    const move = { ...MOVE, fill: 'forwards' } as const
    const first = { ...FADE, fill: 'forwards' } as const
    const second = { ...LATE, fill: 'forwards' } as const
    /** Cut out of the full size, with the same corners on the way. */
    const cut = (edge: number, small: number, full: number) =>
      way(
        {
          '--t': `${tall - 42 + edge}px`,
          '--l': `${side + edge}px`,
          '--r': `${side + edge}px`,
          '--q': `${small}px`,
        },
        { '--t': `${edge}px`, '--l': `${edge}px`, '--r': `${edge}px`, '--q': `${full}px` },
      )
    const part = (name: string) => it.querySelector<HTMLElement>(`.write-${name}`)!
    const moves = part('edge').animate(cut(0, 21, 24), move)
    part('face').animate(cut(1, 19.6, 22.6), move)
    part('face').animate(way({ backgroundColor: '#ffffff' }, { backgroundColor: '#efeff1' }), move)
    part('shade').animate(
      way(
        { inset: `${tall - 42}px ${side}px 0px`, borderRadius: '21px' },
        { inset: '0px 0px 0px', borderRadius: '24px' },
      ),
      move,
    )
    for (const one of it.querySelectorAll('.write-paper > *, .write-base > *'))
      one.animate(way({ opacity: 0 }, { opacity: 1 }), first)
    if (!bar) {
      it.animate(way({ translate: '0 12px' }, { translate: '0 0' }), move)
      it.animate(way({ opacity: 0 }, { opacity: 1 }), second)
    }
    moves.onfinish = gone
  }, [!gone])
  // The mail above gets as much room below it as this takes.
  useLayoutEffect(() => {
    if (gone) return props.tall(0)
    const look = () => {
      if (resizing.current[0]?.playState !== 'running') props.tall(box.current!.offsetHeight + 12)
    }
    look()
    const watch = new ResizeObserver(look)
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [!gone])

  // What one answers is moved up until its end can be seen above.
  useEffect(() => {
    const page = mail && box.current!.parentElement!.querySelector('.letter-page')
    const last = page && Array.from(page.querySelectorAll('.part')).at(-1)?.getBoundingClientRect()
    if (!page || !last) return
    const free = page.clientHeight - box.current!.offsetHeight - 36
    const hidden = last.bottom - page.getBoundingClientRect().top - free
    if (hidden > 0 && last.height < free) page.scrollBy({ top: hidden, behavior: 'smooth' })
  }, [])
  const send = (at = 0, sure = false) => {
    const field = document.activeElement
    // Takes an address along that is still being typed.
    if (field instanceof HTMLInputElement) field.blur()
    setTimeout(() => {
      const it = latest.current
      const all = [...it.to, ...it.cc, ...it.bcc]
      const bad = all.find((one) => !ADDRESS.test(one.address))
      if (!all.length) return say({ text: 'Add someone to send it to', icon: 'from' })
      if (bad) return say({ text: `${bad.address} isn’t an email address`, icon: 'at-sign' })
      const unsure = sure ? '' : doubt(it)
      if (unsure)
        return say({ text: unsure, icon: 'help', label: 'Send anyway', run: () => send(at, true) })
      const html = support && along ? `${it.html}<div><br></div><div>${SYSTEM}</div>` : it.html
      sending.current = !at
      props.send({ ...it, html }, at)
    })
  }

  const attach = (list: FileList | null) => {
    const files = Array.from(list ?? []).flatMap((file) => source.attach(file) ?? [])
    const have = new Set(latest.current.files.map((one) => one.path))
    change({ files: [...latest.current.files, ...files.filter((one) => !have.has(one.path))] })
  }

  /** Everything above the signature and the empty line in front of it. If those were touched by what comes in
      here, the browser would pull the signature up into the text. */
  const body = () => {
    const it = editor.current!
    const range = document.createRange()
    range.selectNodeContents(it)
    const end = it.querySelector(`:scope > .${SIGNATURE}`)
    if (!end) return range
    const gap = end.previousElementSibling
    const last = gap && !gap.textContent.trim() ? (gap.previousElementSibling ?? gap) : gap
    if (last) range.setEnd(last, last.childNodes.length)
    else range.setEndBefore(end)
    return range
  }
  const select = (range: Range) => {
    editor.current!.focus({ preventScroll: true })
    getSelection()?.removeAllRanges()
    getSelection()?.addRange(range)
  }
  const fails = (error: Error) => {
    setBusy(false)
    say({ text: error.message, icon: 'help', stay: 7000 })
  }
  const insert = (text: string) => {
    const picked = getSelection()
    const here = !!picked?.rangeCount && editor.current!.contains(picked.anchorNode) && !blank
    select(here ? picked.getRangeAt(0).cloneRange() : body())
    grow(sheet.current!, () => document.execCommand('insertHTML', false, textToHtml(text)))
    typed()
  }
  const rewrite = (how: Rewrite) => {
    const before = wordsOf(latest.current.html)
    if (!before) return
    setBusy(true)
    const then = (after: string) => {
      setBusy(false)
      // Somebody has closed it in the meantime.
      if (!editor.current) return
      if (after === before) return say({ text: 'Nothing to change', icon: 'check' })
      select(body())
      grow(sheet.current!, () => document.execCommand('insertHTML', false, textToHtml(after)))
      typed()
      say({
        text: 'Changed',
        icon: 'ask',
        label: 'Undo',
        run: () => {
          if (!editor.current) return
          editor.current.focus()
          grow(sheet.current!, () => document.execCommand('undo'))
          typed()
        },
      })
    }
    source.rewrite(before, how).then(then, fails)
  }
  const support = how === 'support'
  const topic = TOPICS.find(([, , subject]) => subject === draft.subject) ?? TOPICS[0]
  const from = draft.from?.address ?? owners[0]?.address ?? ''
  const mine = senderOf(from)?.signature ?? ''
  const signed = draft.html.includes(SIGNATURE)
  const sign = () => {
    // Without one there is nothing to add yet.
    if (!signed && !mine) return openSettings('accounts', homeOf(from)?.address ?? from)
    const it = editor.current!
    grow(sheet.current!, () => {
      if (signed)
        for (const one of it.querySelectorAll(`.${SIGNATURE}`)) {
          // The empty line in front of it belongs to it.
          const gap = one.previousElementSibling
          if (gap?.previousElementSibling && !gap.textContent.trim()) gap.remove()
          one.remove()
        }
      else it.insertAdjacentHTML('beforeend', `<div><br></div>${signatureHtml(mine)}`)
    })
    typed()
  }
  /** Another address sends it, with the signature that belongs to it. */
  const sendAs = (address: string) => {
    const next = senderOf(address)?.signature ?? ''
    const it = editor.current!
    const { id, name = '' } = senderOf(address) ?? {}
    change({ from: { name, address }, ...(id && { accountId: id }) })
    if (!signed && !next) return
    grow(sheet.current!, () => {
      const old = it.querySelector(`.${SIGNATURE}`)
      if (old && next) old.outerHTML = signatureHtml(next)
      else if (next) it.insertAdjacentHTML('beforeend', `<div><br></div>${signatureHtml(next)}`)
      else old?.remove()
    })
    typed()
  }

  const ask = (kind: string, button: Element, content: Content) =>
    setMenu(
      menu?.kind === kind && !menu.away
        ? { ...menu, away: true }
        : { kind, at: atButton(button), content },
    )
  const howMenu = (): Content => ({
    ...(!mail && { title: 'From' }),
    sheet: [
      ...(mail
        ? (['reply', 'all', 'forward'] as const).map((one): Item => ({
            label: HOW[one].label,
            icon: HOW[one].icon,
            ...(one === how && { on: true }),
            run: () => one !== how && turn(one),
          }))
        : []),
      ...mySenders.map(({ address: one }): Item => ({
        label: mail ? `From ${one}` : one,
        icon: 'from',
        ...(one === from && { on: true }),
        run: () => sendAs(one),
      })),
    ],
    base: support
      ? []
      : [
          ...(titled
            ? []
            : [
                { label: 'Edit the subject', icon: 'subject', run: () => setTitled(true) } as const,
              ]),
          // In a narrow window there is no room for the two buttons.
          ...(['cc', 'bcc'] as const)
            .filter((one) => !copies[one])
            .map((one): Item => ({
              label: one === 'cc' ? 'Add Cc, a copy' : 'Add Bcc, a hidden copy',
              icon: 'users',
              run: () => setCopies({ ...copies, [one]: true }),
            })),
        ],
  })

  /** A first version of the answer, out of the mail it is for. */
  const first = () => {
    const about = desk.all().find(({ id }) => id === mail)
    if (!about) return
    setBusy(true)
    source.suggest(about).then((words) => {
      setBusy(false)
      if (!editor.current) return
      insert(words)
      setFresh(true)
    }, fails)
  }
  /** When it should leave, or a day from the calendar. */
  const sendMenu = (button: Element): Content => {
    const show = (kind: string, content: Content) =>
      setMenu({ kind, at: atButton(button), content })
    return laterMenu({
      title: 'Send it',
      pick: (at) => send(at),
      other: () =>
        show('day', {
          title: 'Send it',
          back: () => show('later', sendMenu(button)),
          days: (at) => send(at),
          sheet: [],
        }),
    })
  }
  const templateMenu = (button: Element): Content => ({
    title: 'Templates',
    sheet: templates
      .filter(({ name }) => name)
      .map(({ name, text }) => ({
        label: name,
        icon: 'file-text',
        run: () => {
          const [to] = draft.to
          insert(text.replaceAll('{name}', to ? nameOf(to).split(' ')[0]! : ''))
        },
      })),
    base: [
      ...(blank
        ? []
        : [
            {
              label: 'Save this as a template',
              icon: 'plus' as const,
              run: () =>
                setMenu({
                  kind: 'save',
                  at: atButton(button),
                  content: {
                    title: 'Save as a template',
                    back: () =>
                      setMenu({
                        kind: 'template',
                        at: atButton(button),
                        content: templateMenu(button),
                      }),
                    ask: {
                      hint: 'Its name',
                      does: 'Save',
                      run: (name) => {
                        const text = wordsOf(latest.current.html)
                        settings.save({
                          templates: [...templates, { id: nextId(templates), name, text }],
                        })
                        say({ text: `Saved as “${name}”`, icon: 'check' })
                      },
                    },
                    sheet: [],
                  },
                }),
            },
          ]),
      {
        label: 'Edit templates',
        icon: 'drafts',
        run: () => openSettings('mail', 'templates'),
      },
    ],
  })

  const { label, icon } = HOW[how]
  const resizeLabel = expanded ? 'Restore composer' : 'Expand composer'
  return (
    <>
      <section
        ref={box}
        className="write"
        data-expanded={expanded || undefined}
        aria-label={label}
        inert={!!gone}
        data-over={over || undefined}
        onKeyDown={(e) => {
          if (deedOf(e.nativeEvent) === 'send') {
            e.preventDefault()
            send()
          } else if (e.key === 'Escape' && !e.defaultPrevented) {
            e.preventDefault()
            props.close()
          }
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false)}
        onDrop={(e) => {
          setOver(false)
          if (!e.dataTransfer.files.length) return
          e.preventDefault()
          attach(e.dataTransfer.files)
        }}
      >
        <div className="write-shade" />
        <div className="write-edge cut">
          <div className="write-face cut">
            <div className="write-in">
              <Glides
                className="write-paper"
                of={[copies.cc, copies.bcc, titled, !!note, styling, along].join()}
              >
                <div className="write-row">
                  {mail && (
                    <button
                      type="button"
                      className="tab write-how"
                      aria-label={`${label}, change it`}
                      aria-expanded={menu?.kind === 'how' && !menu.away}
                      onClick={(e) => ask('how', e.currentTarget, howMenu())}
                    >
                      <Sign name={icon} size={16} />
                      {label}
                      <Sign name="chevron-down" size={12} />
                    </button>
                  )}
                  {support ? (
                    <span className="people">
                      <span>To</span>
                      <span className="person" data-tip={SUPPORT.address}>
                        {SUPPORT.name}
                      </span>
                    </span>
                  ) : (
                    <People label="To" value={draft.to} change={(to) => change({ to })} />
                  )}
                  {(['cc', 'bcc'] as const).map(
                    (one) =>
                      !support &&
                      !copies[one] && (
                        <button
                          key={one}
                          type="button"
                          className="tab write-more"
                          data-tip={
                            one === 'cc'
                              ? 'Copy: gets it too, and everyone sees that'
                              : 'Hidden copy: gets it too, but nobody sees that'
                          }
                          onClick={() => setCopies({ ...copies, [one]: true })}
                        >
                          {one === 'cc' ? 'Cc' : 'Bcc'}
                        </button>
                      ),
                  )}
                  <button
                    type="button"
                    className="tab only-icon"
                    data-tip={resizeLabel}
                    aria-label={resizeLabel}
                    aria-expanded={expanded}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      resizeFrom.current = composerBounds(box.current!)
                      setExpanded(!expanded)
                    }}
                  >
                    <Sign name={expanded ? 'fullscreen-exit' : 'fullscreen'} size={16} />
                  </button>
                  <button
                    type="button"
                    className="tab only-icon"
                    data-tip="Close and keep it"
                    data-key="Esc"
                    aria-label="Close and keep it"
                    onClick={() => props.close()}
                  >
                    <Sign name="close" size={16} />
                  </button>
                </div>
                {!mail && (
                  <div className="write-row write-from">
                    <span>From</span>
                    <button
                      type="button"
                      className="tab write-how"
                      aria-label={`From ${from}, change it`}
                      aria-expanded={menu?.kind === 'how' && !menu.away}
                      onClick={(e) => ask('how', e.currentTarget, howMenu())}
                    >
                      <b>{from}</b>
                      <Sign name="chevron-down" size={12} />
                    </button>
                  </div>
                )}
                {support && (
                  <div className="write-row write-about">
                    <span>About</span>
                    <Choice
                      label="What it is about"
                      value={topic[0]}
                      of={TOPICS.map(([one, name]) => [one, name] as const)}
                      change={(next) =>
                        change({ subject: TOPICS.find(([one]) => one === next)![2] })
                      }
                    />
                  </div>
                )}
                {copies.cc && (
                  <div className="write-row">
                    <People
                      label="Cc"
                      value={draft.cc}
                      eager={!draft.cc.length}
                      change={(cc) => change({ cc })}
                    />
                  </div>
                )}
                {copies.bcc && (
                  <div className="write-row">
                    <People
                      label="Bcc"
                      value={draft.bcc}
                      eager={!draft.bcc.length}
                      change={(bcc) => change({ bcc })}
                    />
                  </div>
                )}
                {titled && (
                  <input
                    className="write-title"
                    placeholder="Subject"
                    aria-label="Subject"
                    value={draft.subject}
                    onChange={(e) => change({ subject: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || e.ctrlKey || e.metaKey) return
                      e.preventDefault()
                      editor.current!.focus()
                    }}
                  />
                )}
                {note && (
                  <div className="write-note" role="alert">
                    <Sign name="shield-alert" size={16} />
                    <span>{note.text}</span>
                    {note.other && (
                      <button
                        type="button"
                        className="tab"
                        onClick={() => {
                          change({ to: [{ name: '', address: note.other }] })
                          setNote(null)
                        }}
                      >
                        Write to {note.other}
                      </button>
                    )}
                    <button
                      type="button"
                      className="tab only-icon"
                      aria-label="Close this note"
                      onClick={() => setNote(null)}
                    >
                      <Sign name="close" size={14} />
                    </button>
                  </div>
                )}
                <Glides
                  box={sheet}
                  className="write-scroll"
                  of={[fresh, quote, draft.files.length > 0].join()}
                >
                  <div
                    ref={editor}
                    className="prose write-text"
                    contentEditable
                    suppressContentEditableWarning
                    role="textbox"
                    aria-multiline
                    aria-label="Mail"
                    data-blank={
                      blank
                        ? support
                          ? topic[3]
                          : 'Write your mail. Markdown works too'
                        : undefined
                    }
                    data-busy={busy || undefined}
                    onInput={typed}
                    onPaste={(e) => {
                      const { files } = e.clipboardData
                      const html = e.clipboardData.getData('text/html')
                      const text = e.clipboardData.getData('text/plain')
                      e.preventDefault()
                      if (files.length && !text) return attach(files)
                      if (pasteText(e.currentTarget, text, html)) typed()
                      else if (html) document.execCommand('insertHTML', false, cleanSimple(html))
                      else insertPlain(text)
                    }}
                  />
                  {fresh && (
                    <p className="write-ai">
                      <Sign name="ask" size={14} />
                      The AI wrote this. Read it before you send it.
                    </p>
                  )}
                  {draft.quote && (
                    <>
                      <button
                        type="button"
                        className="earlier"
                        aria-label={quote ? 'Hide the mail below' : 'Show the mail below'}
                        aria-expanded={quote}
                        data-tip={quote ? 'Hide the mail below' : 'Show the mail below'}
                        onClick={() => setQuote(!quote)}
                      >
                        <i />
                        <i />
                        <i />
                      </button>
                      {quote && (
                        <div
                          className="prose write-quote"
                          dangerouslySetInnerHTML={{ __html: cleanSimple(draft.quote) }}
                        />
                      )}
                    </>
                  )}
                  {draft.files.length > 0 && (
                    <Glides className="file-cards write-files" of={draft.files.length}>
                      {draft.files.map((file) => (
                        <Attached
                          key={file.path}
                          file={file}
                          remove={() =>
                            change({ files: draft.files.filter((one) => one !== file) })
                          }
                        />
                      ))}
                    </Glides>
                  )}
                </Glides>
                {support && along && (
                  <div className="write-along">
                    <Sign name="bolt" size={14} />
                    <span>Goes along: {SYSTEM}. Nothing from your mail.</span>
                    <button
                      type="button"
                      className="tab only-icon"
                      data-tip="Leave it out"
                      aria-label="Leave it out"
                      onClick={() => setAlong(false)}
                    >
                      <Sign name="close" size={14} />
                    </button>
                  </div>
                )}
                {styling && <Styles editor={editor} change={typed} />}
              </Glides>
              <div className="write-base">
                <button type="button" className="pill" data-main onClick={() => send()}>
                  <Sign name="new" size={16} />
                  Send
                </button>
                {!support && (
                  <Tool
                    icon="schedule"
                    label="Send later"
                    open={menu?.kind === 'later' && !menu.away}
                    onClick={(button) => ask('later', button, sendMenu(button))}
                  />
                )}
                <span className="grow" />
                <Tool
                  icon="type"
                  label="Text style"
                  on={styling}
                  onClick={() => setStyling(!styling)}
                />
                {ai && !support && (
                  <Tool
                    icon="ask"
                    label={busy ? 'Writing' : blank ? 'Write it with AI' : 'Fix or rewrite'}
                    off={busy || (blank && !mail)}
                    open={menu?.kind === 'rewrite' && !menu.away}
                    onClick={(button) =>
                      ask('rewrite', button, {
                        title: 'AI',
                        sheet: blank
                          ? [{ label: 'Write a first version', icon: 'write', run: first }]
                          : REWRITES.map(([how, name, icon]) => ({
                              label: name,
                              icon,
                              run: () => rewrite(how),
                            })),
                        base: [
                          { label: 'AI settings', icon: 'settings', run: () => openSettings('ai') },
                        ],
                      })
                    }
                  />
                )}
                <Tool icon="files" label="Attach files" onClick={() => picker.current!.click()} />
                {!support && (
                  <Tool
                    icon="clipboard"
                    label="Templates"
                    open={(menu?.kind === 'template' || menu?.kind === 'save') && !menu.away}
                    onClick={(button) => ask('template', button, templateMenu(button))}
                  />
                )}
                {!support && (
                  <Tool
                    icon="signature"
                    label={signed ? 'Leave out the signature' : 'Add the signature'}
                    on={signed}
                    onClick={sign}
                  />
                )}
                <Tool
                  icon="trash"
                  label="Delete this draft"
                  onClick={() => props.drop(latest.current)}
                />
              </div>
            </div>
          </div>
        </div>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            attach(e.target.files)
            e.target.value = ''
          }}
        />
      </section>
      {menu && (
        <Menu
          key={menu.kind}
          label={menu.kind}
          at={menu.at}
          away={!!menu.away}
          content={menu.content}
          onClose={() => setMenu((now) => (now === menu ? undefined : now))}
        />
      )}
    </>
  )
}

function Tool(props: {
  icon: SignName
  label: string
  open?: boolean
  on?: boolean
  off?: boolean
  onClick: (button: Element) => void
}) {
  return (
    <button
      type="button"
      className="tab only-icon"
      data-tip={props.label}
      aria-label={props.label}
      aria-expanded={props.open}
      aria-pressed={props.on}
      disabled={props.off}
      // The cursor stays where it is in the text.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => props.onClick(e.currentTarget)}
    >
      <Sign name={props.icon} />
    </button>
  )
}

function Attached({ file, remove }: { file: DraftFile; remove: () => void }) {
  const { icon, color } = looksLike(file.name)
  return (
    <div className="file-card">
      <div className="file-open">
        <span className="file-look" data-color={color}>
          <Sign name={icon} size={18} />
        </span>
        <span className="file-name">
          <b>
            <span>{file.name}</span>
          </b>
          <small>{sizeOf(file.size)}</small>
        </span>
      </div>
      <button
        type="button"
        className="tab only-icon"
        aria-label={`Remove ${file.name}`}
        onClick={remove}
      >
        <Sign name="close" size={16} />
      </button>
    </div>
  )
}

/** Who gets it: names one can take out again, and a field that knows the people you write with. */
function People(props: {
  label: string
  value: Address[]
  /** Somebody asked for this line, so the cursor goes there. */
  eager?: boolean
  change: (value: Address[]) => void
}) {
  const { label, value } = props
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const [on, setOn] = useState(false)
  const row = useRef<HTMLElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const born = useRef(performance.now())
  const suggestions = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (props.eager) field.current!.focus({ preventScroll: true })
  }, [])
  const query = text.trim().toLowerCase()
  const [known, setKnown] = useState<Address[]>([])
  useEffect(() => {
    if (!on) return
    let live = true
    void Promise.resolve(query ? source.find(query) : source.people()).then(
      (all) => live && setKnown(all),
      () => {},
    )
    return () => {
      live = false
    }
  }, [on, query])
  const found =
    !on || (!query && value.length)
      ? []
      : known.filter((one) => !value.some((have) => have.address === one.address)).slice(0, 5)

  const add = (list: Address[]) => {
    const have = new Set(value.map((one) => one.address.toLowerCase()))
    props.change([...value, ...list.filter((one) => !have.has(one.address.toLowerCase()))])
    setText('')
    setAt(0)
  }
  const press = (e: Key) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) return
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) {
      e.preventDefault()
      setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length)
    } else if (['Enter', 'Tab', ',', ';'].includes(e.key) && query) {
      e.preventDefault()
      const typed = parse(text)
      if (typed.some((one) => ADDRESS.test(one.address))) add(typed)
      else if (found[at]) add([found[at]])
      else add(typed)
    } else if (e.key === 'Backspace' && !text && value.length) props.change(value.slice(0, -1))
    else if (e.key === 'Escape' && found.length && query) {
      e.preventDefault()
      setText('')
    }
  }

  // The list keeps what stood in it while it fades out.
  const names = found.map((one) => one.address).join()
  const [list, setList] = useState<{ found: Address[]; query: string; left: number; top: number }>()
  useLayoutEffect(() => {
    if (names) {
      // Measure before transforms. The list shares the composer's scale and origin.
      let left = 0
      let top = row.current!.offsetHeight + 4
      for (let node = row.current; node && !node.classList.contains('write'); node = node.offsetParent as HTMLElement | null) {
        left += node.offsetLeft
        top += node.offsetTop
      }
      return setList({ found, query, left, top })
    }
    const done = setTimeout(() => setList(undefined), FADE.duration)
    return () => clearTimeout(done)
  }, [names, query])
  useLayoutEffect(() => {
    if (list && names) return openSuggestions(suggestions.current!, performance.now() - born.current)
  }, [!!list, !!names])
  // Pop new recipients in place, whether picked with the mouse or keyboard.
  const previous = useRef(value.length)
  useLayoutEffect(() => {
    const added = value.length - previous.current
    previous.current = value.length
    if (added <= 0 || still()) return
    const chips = row.current!.querySelectorAll('.person:not([inert])')
    for (const chip of Array.from(chips).slice(-added)) {
      chip.animate({ scale: [0.86, 1] }, {
        duration: 230, easing: 'cubic-bezier(0.2, 1.5, 0.4, 1)',
      })
    }
  }, [value])

  return (
    <Glides as="label" box={row} className="people" of={value}>
      <span>{label}</span>
      {value.map((one) => (
        <span
          key={one.address}
          className="person"
          data-tip={one.address}
          data-bad={!ADDRESS.test(one.address) || undefined}
        >
          {nameOf(one)}
          <button
            type="button"
            aria-label={`Take out ${nameOf(one)}`}
            onClick={() => props.change(value.filter((other) => other !== one))}
          >
            <Sign name="close" size={12} />
          </button>
        </span>
      ))}
      <input
        ref={field}
        value={text}
        aria-label={label}
        spellCheck={false}
        onFocus={() => setOn(true)}
        onBlur={() => {
          setOn(false)
          const typed = parse(text)
          if (typed.length) add(typed)
        }}
        onChange={(e) => {
          setText(e.target.value)
          setAt(0)
        }}
        onKeyDown={press}
        onPaste={(e) => {
          const list = parse(e.clipboardData.getData('text'))
          if (list.length < 2) return
          e.preventDefault()
          add(list)
        }}
      />
      {list &&
        createPortal(
          <div
            ref={suggestions}
            className="suggest"
            data-gone={!names || undefined}
            style={{ left: list.left, top: list.top }}
          >
            {list.found.map((one, n) => (
              <button
                key={one.address}
                type="button"
                tabIndex={-1}
                data-on={n === at || undefined}
                onPointerMove={() => n !== at && setAt(n)}
                onPointerDown={(e) => {
                  e.preventDefault()
                  add([one])
                }}
              >
                <Sign name="from" size={16} />
                <span>{match(one.name, list.query)}</span>
                {list.query && !one.name.toLowerCase().includes(list.query) ? (
                  <small style={{ color: 'inherit' }}>{match(one.address, list.query)}</small>
                ) : <small>{one.address}</small>}
              </button>
            ))}
          </div>,
          row.current!.closest('.write')!,
        )}
    </Glides>
  )
}

const STYLES: [command: string, icon: SignName, label: string, key?: string][] = [
  ['bold', 'bold', 'Bold', 'Ctrl B'],
  ['italic', 'italic', 'Italic', 'Ctrl I'],
  ['underline', 'underline', 'Underline', 'Ctrl U'],
  ['strikeThrough', 'strikethrough', 'Strikethrough', '~~'],
  ['title', 'heading', 'Heading', '#'],
  ['insertUnorderedList', 'list', 'List', '-'],
  ['insertOrderedList', 'list-ordered', 'Numbered list', '1.'],
  ['quote', 'quote', 'Quote', '>'],
  ['code', 'code', 'Code', '`'],
]
const TITLES = 'h1, h2, h3, h4'

const active = (command: string) => {
  if (command === 'quote') return !!near('blockquote')
  if (command === 'title') return !!near(TITLES)
  if (command === 'code') return !!near('code, pre')
  return document.queryCommandState(command)
}
function run(command: string) {
  const turn = (on: boolean, tag: string) =>
    document.execCommand('formatBlock', false, on ? 'div' : tag)
  if (command === 'quote') {
    const on = !!near('blockquote')
    if (on) document.execCommand('outdent')
    turn(on, 'blockquote')
  } else if (command === 'title') turn(!!near(TITLES), 'h2')
  else if (command === 'code') {
    const text = getSelection()?.toString() ?? ''
    if (near('pre') || !text || text.includes('\n')) turn(!!near('pre'), 'pre')
    else document.execCommand('insertHTML', false, `<code>${escapeHtml(text)}</code>`)
  } else document.execCommand(command)
}

/** Everything Markdown can do, for those who like buttons better. */
function Styles(props: { editor: RefObject<HTMLDivElement | null>; change: () => void }) {
  const [on, setOn] = useState<string[]>([])
  useEffect(() => {
    const look = () => {
      const node = getSelection()?.anchorNode
      if (node && props.editor.current?.contains(node))
        setOn(STYLES.map(([command]) => command).filter(active))
    }
    look()
    document.addEventListener('selectionchange', look)
    return () => document.removeEventListener('selectionchange', look)
  }, [])
  return (
    <div className="write-styles" role="toolbar" aria-label="Text style">
      {STYLES.map(([command, icon, label, key]) => (
        <button
          key={command}
          type="button"
          className="tab only-icon"
          data-tip={label}
          data-key={key}
          aria-label={label}
          aria-pressed={on.includes(command)}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const node = getSelection()?.anchorNode
            if (!node || !props.editor.current!.contains(node)) props.editor.current!.focus()
            run(command)
            props.change()
          }}
        >
          <Sign name={icon} size={16} />
        </button>
      ))}
    </div>
  )
}
