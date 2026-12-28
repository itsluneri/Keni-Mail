import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Address, Draft, DraftFile, Rewrite } from '../shared/types.ts'
import { textToHtml } from '../shared/escape.ts'
import type { ReplyNote } from '../shared/notes.ts'
import { useReady } from './Assist.tsx'
import { Avatar, siteFor } from './Avatar.tsx'
import { ADDRESS, SIGNATURE, people as parse, signatureHtml } from '../shared/draft.ts'
import { closeCompose, doubts, isEmpty, send } from './compose.ts'
import { bridge, engine } from './engine.ts'
import { Format, FormatBubble } from './Format.tsx'
import { nameOf, size } from './format.ts'
import { cleanSimple } from './html.ts'
import { Icon, type IconName } from './icons.tsx'
import { insertPlain, pasteText, tidy, useMarks } from './marks.ts'
import { Original } from './Original.tsx'
import { Grow, Shift, Unfold, useLeave, useShift } from './motion.tsx'
import { fail, hideToast, set, toast, useApp } from './store.ts'
import { tip } from './Tip.tsx'
import { IconButton, Menu, Popover, Suggest, WhenMenu } from './ui.tsx'

const REWRITES: [Rewrite, string, IconName][] = [
  ['fix', 'Fix spelling', 'check'],
  ['short', 'Shorter', 'scissors'],
  ['kind', 'Friendlier', 'heart'],
  ['formal', 'More formal', 'briefcase'],
]

const isBlank = (it: HTMLElement) => {
  const copy = it.cloneNode(true) as HTMLElement
  copy.querySelectorAll(`.${SIGNATURE}`).forEach((one) => one.remove())
  return (
    !copy.textContent?.trim() && !copy.querySelector('img, li, blockquote, pre, hr, h1, h2, h3, h4')
  )
}

export function People({
  label,
  value,
  accountId,
  autoFocus,
  senders,
  onText,
  onChange,
}: {
  label: string
  value: Address[]
  accountId: number
  autoFocus?: boolean
  senders?: boolean
  onText?(text: string): void
  onChange(value: Address[]): void
}) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<{ query: string; list: Address[] }>({ query: '', list: [] })
  const [at, setAt] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  useShift(box, value.map((one) => one.address).join())
  const query = text.trim()

  const look = async (what: string) => {
    const list = await engine.contacts(accountId, what, !!senders)
    return list.filter((one) => !value.some((have) => have.address === one.address))
  }

  useEffect(() => {
    if (!query) return setFound({ query: '', list: [] })
    let live = true
    void look(query).then((list) => {
      if (!live) return
      setFound({ query, list })
      setAt(0)
    })
    return () => {
      live = false
    }
  }, [query, accountId, value])

  const write = (next: string) => {
    setText(next)
    onText?.(next.trim())
  }
  const add = (list: Address[]) => {
    const have = new Set(value.map((one) => one.address.toLowerCase()))
    const fresh = list.filter((one) => !have.has(one.address.toLowerCase()))
    if (fresh.length) onChange([...value, ...fresh])
    write('')
    setFound({ query: '', list: [] })
  }
  const enter = async () => {
    const typed = parse(text)
    if (typed.some((one) => ADDRESS.test(one.address))) return add(typed)
    const list = found.query === query ? found.list : await look(query)
    const pick = list[found.query === query ? at : 0]
    if (pick) add([pick])
    else if (!senders) add(typed)
  }

  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    const { length } = found.list
    if (event.key === 'ArrowDown' && length) {
      event.preventDefault()
      setAt((at + 1) % length)
    } else if (event.key === 'ArrowUp' && length) {
      event.preventDefault()
      setAt((at - 1 + length) % length)
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      return
    } else if (['Enter', 'Tab', ',', ';'].includes(event.key) && query) {
      event.preventDefault()
      void enter()
    } else if (event.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
    else if (event.key === 'Escape' && query && senders) {
      event.stopPropagation()
      write('')
    } else if (event.key === 'Escape' && length) {
      event.stopPropagation()
      setFound({ query, list: [] })
    }
  }

  const lost = senders && !!query && found.query === query && !found.list.length
  return (
    <div className="people" ref={box} onClick={() => field.current?.focus()}>
      {value.map((one) => (
        <span
          key={one.address}
          className="person"
          data-tip={one.address}
          data-bad={!ADDRESS.test(one.address) || undefined}
        >
          <Avatar site={siteFor(one)} size={18} />
          <span>{nameOf(one)}</span>
          <button
            type="button"
            aria-label={`Remove ${nameOf(one)}`}
            onClick={() => onChange(value.filter((other) => other !== one))}
          >
            <Icon name="x" size={12} bold />
          </button>
        </span>
      ))}
      <input
        ref={field}
        aria-label={label}
        autoFocus={autoFocus}
        spellCheck={false}
        value={text}
        placeholder={senders && !value.length ? 'Name or address' : ''}
        onChange={(event) => write(event.target.value)}
        onKeyDown={keys}
        onBlur={() => {
          const typed = parse(text)
          if (typed.length && (!senders || typed.every((one) => ADDRESS.test(one.address))))
            add(typed)
        }}
        onPaste={(event) => {
          const list = parse(event.clipboardData.getData('text'))
          if (list.length < 2) return
          event.preventDefault()
          add(list)
        }}
      />
      {(found.list.length > 0 || (lost && !ADDRESS.test(query))) && (
        <Suggest anchor={box}>
          {lost && <p className="menu-title">No one by that name. Enter their full address.</p>}
          {found.list.map((one, index) => (
            <button
              key={one.address}
              type="button"
              className="menu-item"
              data-current={index === at || undefined}
              onPointerMove={() => index !== at && setAt(index)}
              onPointerDown={(event) => {
                event.preventDefault()
                add([one])
              }}
            >
              <Avatar site={siteFor(one)} size={18}>
                <Icon name="user" size={16} />
              </Avatar>
              <span>{nameOf(one)}</span>
              {one.name && <small>{one.address}</small>}
            </button>
          ))}
        </Suggest>
      )}
    </div>
  )
}

function SignatureEditor({
  accountId,
  anchor,
  onClose,
  onDone,
}: {
  accountId: number
  anchor: HTMLElement
  onClose(): void
  onDone(text: string | null): void
}) {
  const account = useApp((s) => s.accounts.find((one) => one.id === accountId))
  const [text, setText] = useState(account?.signature ?? '')
  const use = () => {
    void engine.updateAccount(accountId, { signature: text })
    onDone(text)
  }
  return (
    <Popover
      anchor={anchor}
      onClose={onClose}
      tray={
        <div className="signature-foot">
          <button type="button" className="text-button strong" onClick={use}>
            Use it
          </button>
          <button type="button" className="text-button" onClick={() => onDone('')}>
            Leave it out
          </button>
        </div>
      }
    >
      <div className="signature">
        <p className="menu-title">Signature for {account?.email}</p>
        <textarea
          autoFocus
          rows={4}
          value={text}
          placeholder={'Your name\nyour-site.com'}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
    </Popover>
  )
}

function Frequent({
  accountId,
  open,
  onPick,
}: {
  accountId: number
  open: boolean
  onPick(who: Address): void
}) {
  const [list, setList] = useState<Address[]>([])
  useEffect(() => {
    let live = true
    void engine.contacts(accountId, '').then((found) => live && setList(found.slice(0, 5)))
    return () => {
      live = false
    }
  }, [accountId])
  return (
    <Unfold open={open && list.length > 0}>
      <div className="frequent">
        {list.map((one) => (
          <button
            key={one.address}
            type="button"
            data-tip={one.address}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => onPick(one)}
          >
            <Avatar site={siteFor(one)} size={18} />
            <span>{nameOf(one)}</span>
          </button>
        ))}
      </div>
    </Unfold>
  )
}

export function ComposeView({
  draft: first,
  note,
}: {
  draft: Draft
  note?: ReplyNote | undefined
}) {
  const accounts = useApp((s) => s.accounts)
  const [draft, setDraft] = useState(first)
  const [more, setMore] = useState(first.cc.length > 0 || first.bcc.length > 0)
  const forwarding = first.quote.includes('lm-forward')
  const [menu, setMenu] = useState<'from' | 'later' | 'signature' | 'rewrite' | null>(null)
  const [rewriting, setRewriting] = useState(false)
  const ready = useReady()
  const [dropping, setDropping] = useState(false)
  const [styling, setStyling] = useState(false)
  const [saved, setSaved] = useState(first.updated > 0)
  const [warned, setWarned] = useState(!!note)
  const [blank, setBlank] = useState(false)
  const editor = useRef<HTMLDivElement>(null)
  const from = useRef<HTMLButtonElement>(null)
  const later = useRef<HTMLSpanElement>(null)
  const pen = useRef<HTMLSpanElement>(null)
  const robot = useRef<HTMLSpanElement>(null)
  const latest = useRef(first)
  const done = useRef(false)
  const sent = useRef(false)
  const box = useRef<HTMLDivElement>(null)
  latest.current = draft
  useLeave(box, { pinned: true, when: () => sent.current })

  const change = (patch: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...patch }))
  }
  const typed = () => {
    const it = editor.current
    if (!it) return
    setBlank(isBlank(it))
    change({ html: tidy(it.innerHTML) })
  }
  useMarks(editor, typed)
  const account = accounts.find((one) => one.id === draft.accountId)

  useLayoutEffect(() => {
    const it = editor.current
    if (!it) return
    it.innerHTML = first.html
    setBlank(isBlank(it))
    document.execCommand('defaultParagraphSeparator', false, 'div')
    if (!first.to.length) return
    it.focus()
    getSelection()?.collapse(it.firstElementChild ?? it, 0)
  }, [first])

  useEffect(() => {
    void engine.editing(first.id)
    return () => void engine.editing('')
  }, [first.id])

  useEffect(() => {
    if (draft === first) return
    const timer = setTimeout(() => {
      if (!done.current && !isEmpty(draft))
        void engine.saveDraft(draft).then(
          () => setSaved(true),
          () => setSaved(false),
        )
    }, 400)
    return () => clearTimeout(timer)
  }, [draft, first])

  useEffect(
    () => () => {
      if (done.current) return
      const it = latest.current
      if (isEmpty(it)) void engine.deleteDraft(it.id)
      else if (it !== first) void engine.saveDraft(it)
    },
    [first],
  )

  const sendNow = (at = 0, sure = false) => {
    const it = latest.current
    const people = [...it.to, ...it.cc, ...it.bcc]
    const bad = people.find((one) => !ADDRESS.test(one.address))
    if (!people.length) return toast('Add someone to send it to.')
    if (bad) return toast(`${bad.address} isn’t an email address.`)
    const doubt = sure ? '' : doubts(it)
    if (doubt)
      return toast(
        doubt,
        {
          label: 'Send anyway',
          run: () => {
            hideToast()
            sendNow(at, true)
          },
        },
        9000,
      )
    done.current = true
    sent.current = true
    void send(it, at).then((went) => {
      done.current = went
      sent.current = went
    })
  }

  const attach = (list: DraftFile[]) => {
    const have = new Set(latest.current.files.map((one) => one.path))
    change({ files: [...latest.current.files, ...list.filter((one) => !have.has(one.path))] })
  }

  const pick = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.onchange = () => attach(fromList(input.files))
    input.click()
  }

  const fromList = (files: FileList | null) =>
    [...(files ?? [])]
      .map((file) => ({ name: file.name, path: bridge.pathOf(file), size: file.size }))
      .filter((file) => file.path)

  const applySignature = (text: string | null) => {
    setMenu(null)
    const it = editor.current
    if (!it || text === null) return
    it.querySelectorAll(`.${SIGNATURE}`).forEach((one) => one.remove())
    if (text.trim()) {
      const gap = it.lastElementChild?.textContent?.trim() || !it.lastElementChild
      it.insertAdjacentHTML('beforeend', (gap ? '<div><br></div>' : '') + signatureHtml(text))
    }
    typed()
  }

  /** Changes the selected words, or everything above the signature. Ctrl Z brings them back. */
  const rewrite = async (how: Rewrite) => {
    const it = editor.current
    const picked = getSelection()
    if (!it || !picked) return
    const range = document.createRange()
    const some =
      !picked.isCollapsed && it.contains(picked.anchorNode) && it.contains(picked.focusNode)
    if (some && picked.rangeCount) {
      const now = picked.getRangeAt(0)
      range.setStart(now.startContainer, now.startOffset)
      range.setEnd(now.endContainer, now.endOffset)
    } else {
      const end = it.querySelector(`.${SIGNATURE}`)
      range.selectNodeContents(it)
      if (end) range.setEndBefore(end)
    }
    if (range.cloneContents().querySelector('img'))
      return toast('Select only words. Pictures can’t be rewritten.')
    picked.removeAllRanges()
    picked.addRange(range)
    const words = picked.toString().trim()
    picked.collapseToEnd()
    if (!words) return
    const before = it.innerHTML
    setRewriting(true)
    try {
      const text = await engine.rewrite(words, how)
      if (it.innerHTML !== before) return toast('You kept writing, so nothing was changed.')
      if (text === words) return toast('Nothing to change')
      it.focus()
      picked.removeAllRanges()
      picked.addRange(range)
      document.execCommand('insertHTML', false, textToHtml(text))
      typed()
      toast('Changed', {
        label: 'Undo',
        run: () => {
          hideToast()
          it.focus()
          document.execCommand('undo')
          typed()
        },
      })
    } catch (error) {
      fail(error)
    } finally {
      setRewriting(false)
    }
  }

  const discard = () => {
    done.current = true
    const it = latest.current
    void engine.deleteDraft(it.id)
    closeCompose()
    if (!isEmpty(it))
      toast('Draft deleted', {
        label: 'Undo',
        run: () => {
          hideToast()
          void engine.saveDraft({ ...it, serverId: 0 })
          set({ route: { name: 'compose', draft: it, back: { name: 'list' } } })
        },
      })
  }

  return (
    <div
      className="screen"
      onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
          event.preventDefault()
          sendNow()
        }
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDropping(true)
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropping(false)
      }}
      onDrop={(event) => {
        setDropping(false)
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        attach(fromList(event.dataTransfer.files))
      }}
    >
      <div className="bar">
        <div className="bar-left">
          <IconButton icon="arrow-left" label="Save and close  Esc" onClick={closeCompose} />
          <span className="bar-title">
            {first.threadId
              ? forwarding
                ? 'Forward'
                : 'Reply'
              : forwarding
                ? 'Forward'
                : 'New message'}
          </span>
        </div>
        <div className="bar-right">
          <span className="saved" data-on={saved || undefined}>
            <Icon name="check" size={16} />
            Draft saved
          </span>
        </div>
      </div>
      <section className="pane compose">
        <div className="page">
          <div className="column">
            {note && (
              <Unfold open={warned}>
                <div className="warning" role="alert">
                  <Icon name="alert-circle" size={18} />
                  <div>
                    <strong>{note.text}</strong>
                    {note.other && <p>{note.other} is named in the message.</p>}
                  </div>
                  <span>
                    {note.other && (
                      <button
                        type="button"
                        className="soft-button"
                        onClick={() => {
                          change({ to: [{ name: '', address: note.other }] })
                          setWarned(false)
                        }}
                      >
                        Write there instead
                      </button>
                    )}
                    <IconButton label="Close this note" onClick={() => setWarned(false)}>
                      <Icon name="x" size={14} />
                    </IconButton>
                  </span>
                </div>
              </Unfold>
            )}
            <div ref={box} className="tray writer">
              <div className="paper letter">
                <div className="heads">
                  <div className="field">
                    <label>From</label>
                    <button
                      ref={from}
                      type="button"
                      className="pick-from"
                      disabled={accounts.length < 2}
                      onClick={() => setMenu('from')}
                    >
                      {account?.email}
                      {accounts.length > 1 && <Icon name="chevron-down" size={14} />}
                    </button>
                  </div>
                  <Shift className="field" now={String(more)}>
                    <label>To</label>
                    <People
                      label="To"
                      value={draft.to}
                      accountId={draft.accountId}
                      autoFocus={!first.to.length}
                      onChange={(to) => change({ to })}
                    />
                    {!more && (
                      <button type="button" className="text-button" onClick={() => setMore(true)}>
                        Cc Bcc
                      </button>
                    )}
                  </Shift>
                  <Frequent
                    accountId={draft.accountId}
                    open={!draft.to.length}
                    onPick={(who) => change({ to: [...latest.current.to, who] })}
                  />
                  <Unfold open={more}>
                    <div className="field">
                      <label>Cc</label>
                      <People
                        label="Cc"
                        value={draft.cc}
                        accountId={draft.accountId}
                        onChange={(cc) => change({ cc })}
                      />
                    </div>
                    <div className="field">
                      <label>Bcc</label>
                      <People
                        label="Bcc"
                        value={draft.bcc}
                        accountId={draft.accountId}
                        onChange={(bcc) => change({ bcc })}
                      />
                    </div>
                  </Unfold>
                </div>
                <input
                  className="subject-field"
                  placeholder="Subject"
                  aria-label="Subject"
                  value={draft.subject}
                  onChange={(event) => change({ subject: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.metaKey || event.ctrlKey) return
                    event.preventDefault()
                    const it = editor.current
                    it?.focus()
                    if (it) getSelection()?.collapse(it.firstElementChild ?? it, 0)
                  }}
                />
                <div
                  ref={editor}
                  className="editor prose"
                  contentEditable
                  suppressContentEditableWarning
                  role="textbox"
                  aria-multiline
                  aria-label="Message"
                  data-blank={blank ? 'Write your message. Markdown works too.' : undefined}
                  onInput={typed}
                  onClick={(event) => {
                    if (event.target !== event.currentTarget) return
                    const at = [...event.currentTarget.children].findLast(
                      (one) => !one.classList.contains(SIGNATURE),
                    )
                    if (at && getSelection()?.isCollapsed && blank) getSelection()?.collapse(at, 0)
                  }}
                  onPaste={(event) => {
                    const data = event.clipboardData
                    const image = [...data.files].find((file) => file.type.startsWith('image/'))
                    event.preventDefault()
                    if (image && !data.getData('text/plain')) {
                      const reader = new FileReader()
                      reader.onload = () => {
                        editor.current?.focus()
                        document.execCommand(
                          'insertHTML',
                          false,
                          `<img src="${String(reader.result)}">`,
                        )
                      }
                      reader.readAsDataURL(image)
                      return
                    }
                    const html = data.getData('text/html')
                    const text = data.getData('text/plain')
                    if (pasteText(event.currentTarget, text, html)) typed()
                    else if (html) document.execCommand('insertHTML', false, cleanSimple(html))
                    else {
                      if (/^https?:\/\/\S+$/.test(text.trim()) && !getSelection()?.isCollapsed)
                        document.execCommand('createLink', false, text.trim())
                      else insertPlain(text)
                    }
                  }}
                />
                <Unfold open={draft.files.length > 0}>
                  <Grow>
                    <Shift className="files" now={draft.files.map((one) => one.path).join('|')}>
                      {draft.files.map((file) => (
                        <div key={file.path} className="file">
                          <span className="file-open">
                            <Icon name="file-text" size={16} />
                            <span>{file.name}</span>
                            <small>{size(file.size)}</small>
                          </span>
                          <IconButton
                            label={`Remove ${file.name}`}
                            onClick={() =>
                              change({ files: draft.files.filter((one) => one !== file) })
                            }
                          >
                            <Icon name="x" size={14} />
                          </IconButton>
                        </div>
                      ))}
                    </Shift>
                  </Grow>
                </Unfold>
              </div>
              <div className="compose-foot">
                <Unfold open={styling}>
                  <Format editor={editor} onChange={typed} />
                </Unfold>
                <div className="compose-bar">
                  <button
                    type="button"
                    className="primary send"
                    data-send
                    {...tip('Send  ⌘↵')}
                    onClick={() => sendNow()}
                  >
                    <Icon name="send" size={16} />
                    Send
                  </button>
                  <span ref={later}>
                    <IconButton
                      icon="schedule"
                      label="Send later"
                      onClick={() => setMenu('later')}
                    />
                  </span>
                  <span className="grow" />
                  <IconButton
                    icon="type"
                    label="Text style"
                    aria-pressed={styling}
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => setStyling(!styling)}
                  />
                  <Unfold side open={ready}>
                    <span ref={robot}>
                      <IconButton
                        icon="robot"
                        label={rewriting ? 'Rewriting' : 'Fix or rewrite'}
                        data-busy={rewriting || undefined}
                        disabled={blank || rewriting}
                        onPointerDown={(event) => event.preventDefault()}
                        onClick={() => setMenu('rewrite')}
                      />
                    </span>
                  </Unfold>
                  <IconButton icon="paperclip" label="Attach files" data-attach onClick={pick} />
                  <span ref={pen}>
                    <IconButton
                      icon="signature"
                      label="Signature"
                      onClick={() => setMenu('signature')}
                    />
                  </span>
                  <IconButton icon="trash" label="Delete draft" onClick={discard} />
                </div>
              </div>
            </div>
            {draft.quote && <Original draft={draft} start={forwarding} />}
          </div>
        </div>
        <div className="drop" data-on={dropping || undefined} aria-hidden={!dropping}>
          Drop to attach
        </div>
      </section>
      {!styling && <FormatBubble editor={editor} onChange={typed} />}
      {menu === 'from' && from.current && (
        <Menu
          anchor={from.current}
          onClose={() => setMenu(null)}
          items={accounts.map((one) => ({
            label: one.email,
            run: () => {
              change({ accountId: one.id })
              const mine = editor.current?.querySelector(`.${SIGNATURE}`)
              if (mine || one.signature) setTimeout(() => applySignature(one.signature))
            },
          }))}
        />
      )}
      {menu === 'rewrite' && robot.current && (
        <Menu
          anchor={robot.current}
          align="end"
          onClose={() => setMenu(null)}
          items={REWRITES.map(([how, label, icon]) => ({
            label,
            icon,
            run: () => void rewrite(how),
          }))}
        />
      )}
      {menu === 'later' && later.current && (
        <WhenMenu
          title="Send later"
          anchor={later.current}
          onClose={() => setMenu(null)}
          onPick={sendNow}
        />
      )}
      {menu === 'signature' && pen.current && (
        <SignatureEditor
          anchor={pen.current}
          accountId={draft.accountId}
          onClose={() => setMenu(null)}
          onDone={applySignature}
        />
      )}
    </div>
  )
}
