import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { markdownToHtml } from '../shared/markdown.ts'
import { gigabytes, MODELS } from '../shared/models.ts'
import type { ChatLine, LocalInfo, Thread } from '../shared/types.ts'
import { openDraft, replyWith } from './compose.ts'
import { bridge, engine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Shift } from './motion.tsx'
import { fail, get, openPanel, openThread, saveSettings, set, toast, useApp } from './store.ts'
import { IconButton } from './ui.tsx'

const LOOK = 3000

export const isReady = () => !!get().settings?.ai && get().local?.state === 'ready'

export const useReady = () => useApp((s) => !!s.settings?.ai && s.local?.state === 'ready')

let found: LocalInfo | null = null

/** The AI as it was last found. Turning it off keeps this, so nothing vanishes while it folds away. */
export const useLocal = () =>
  useApp(({ local }) => {
    if (local && local.state !== 'off' && local.state !== 'looking') found = local
    return found
  })

export function toggleAssist() {
  const { settings } = get()
  if (!settings) return
  if (!settings.ai) return openPanel('ai')
  const field = document.querySelector<HTMLElement>('[data-ask]')
  if (settings.aiSide && field && document.activeElement !== field) return field.focus()
  void saveSettings({ aiSide: !settings.aiSide })
  if (!settings.aiSide) setTimeout(() => field?.focus(), 60)
}

/** Asks in the sidebar, and shows it if it was hidden. */
export function ask(text: string) {
  const { settings, route } = get()
  if (settings && !settings.aiSide) void saveSettings({ aiSide: true })
  void engine.say(text, route.name === 'thread' ? route.id : '')
}

/** Opens a reply with a first version of the answer in it. */
export async function suggest(thread: Thread) {
  if (get().suggesting) return
  set({ suggesting: thread.id })
  try {
    const text = await engine.suggest(thread.id)
    const { route } = get()
    if (route.name !== 'thread' || route.id !== thread.id)
      return toast('Your reply is ready', {
        label: 'Open',
        run: () => void replyWith(thread, text, false),
      })
    await replyWith(thread, text, false)
  } catch (error) {
    fail(error)
  } finally {
    set({ suggesting: '' })
  }
}

/** Looks for Ollama again and again, so the setup goes on by itself. */
function useLooking(on: boolean) {
  useEffect(() => {
    if (!on) return
    const look = () => void engine.local().then((local) => set({ local }))
    look()
    const timer = setInterval(look, LOOK)
    return () => clearInterval(timer)
  }, [on])
}

export function LocalSetup() {
  const now = useApp((s) => s.local?.state ?? 'looking')
  useLooking(now === 'looking' || now === 'missing' || now === 'empty')
  const latest = useLocal()
  const last = useRef(latest)
  if (latest?.state !== 'ready') last.current = latest
  const local = last.current
  if (!local || local.state === 'ready') return null
  const { state } = local
  if (state === 'missing')
    return (
      <div className="setup">
        <p>The AI runs on this computer, so your mail stays here. It needs Ollama, a free app.</p>
        <div>
          <button
            type="button"
            className="primary"
            onClick={() => bridge.openExternal('https://ollama.com/download')}
          >
            Get Ollama
          </button>
          <small>Open it once and this goes on by itself.</small>
        </div>
      </div>
    )
  if (state === 'loading') {
    const title = MODELS.find((one) => one.name === local.pulling)?.title ?? local.pulling
    return (
      <div className="setup">
        <p>
          Downloading {title} <b>{Math.floor(local.part * 100)}%</b>
        </p>
        <span className="load" role="progressbar" aria-valuenow={Math.floor(local.part * 100)}>
          <i style={{ scale: `${local.part} 1` }} />
        </span>
        <div>
          <button type="button" className="text-button" onClick={() => void engine.stopPull()}>
            Stop
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="setup">
      <p>Pick a size. Bigger ones answer better but need more memory.</p>
      {local.problem && <p className="problem">{local.problem}</p>}
      <ModelList />
    </div>
  )
}

/** Sizes to download, and the ones that are here already. */
export function ModelList() {
  const local = useLocal()
  if (!local) return null
  const others = local.models.filter((one) => !MODELS.some((it) => it.name === one.name))
  const row = (name: string, title: string, size: number, note = '') => {
    const here = local.models.some((one) => one.name === name)
    const used = local.state === 'ready' && local.model === name
    return (
      <li key={name}>
        <span>
          {title}
          <em>{[gigabytes(size), note].filter(Boolean).join(', ')}</em>
        </span>
        {used ? (
          <Icon name="check" size={16} />
        ) : (
          <button
            type="button"
            className={`text-button strong`}
            disabled={!!local.pulling}
            onClick={() =>
              here ? void saveSettings({ aiModel: name }) : void engine.pullModel(name).catch(fail)
            }
          >
            {here
              ? 'Use'
              : local.pulling === name
                ? `${Math.floor(local.part * 100)}%`
                : 'Download'}
          </button>
        )}
      </li>
    )
  }
  return (
    <ul className="models">
      {MODELS.map((one) =>
        row(one.name, one.title, one.size, one.name === local.fits ? 'fits this computer' : ''),
      )}
      {others.map((one) => row(one.name, one.name, one.size))}
    </ul>
  )
}

/** Shows links as words only: they come from mail that nobody checked. */
const said = (text: string) =>
  markdownToHtml(text).replace(/<\/?(a|img)\b[^>]*>|<(div|p)><br><\/\2>/gi, '')

function Said({ line }: { line: ChatLine }) {
  if (line.mine) return <p className="said-mine">{line.text}</p>
  if (line.failed)
    return (
      <p className="said-bad" role="alert">
        {line.failed}
      </p>
    )
  if (!line.text) return null
  return (
    <div className="said">
      <div className="prose" dangerouslySetInnerHTML={{ __html: said(line.text) }} />
      {line.mails.length > 0 && (
        <div className="said-mails">
          {line.mails.map((mail) => (
            <button key={mail.id} type="button" onClick={() => void openThread(mail.id, 0)}>
              <strong>{mail.from}</strong>
              <span>{mail.subject || 'No subject'}</span>
            </button>
          ))}
        </div>
      )}
      {line.draftId && (
        <button type="button" className="soft-button" onClick={() => void openDraft(line.draftId)}>
          <Icon name="edit" size={16} />
          Open the draft
        </button>
      )}
    </div>
  )
}

const ANY = ['What needs me today?', 'What came in this week?', 'Which deliveries are coming?']
const ONE = ['Sum this up', 'What do I have to do here?', 'Write an answer']

function Talk() {
  const chat = useApp((s) => s.chat)
  const reading = useApp((s) => s.route.name === 'thread')
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const low = useRef(true)

  useLayoutEffect(() => {
    const it = field.current
    if (!it) return
    it.style.height = '0'
    it.style.height = `${Math.min(it.scrollHeight, 140)}px`
  }, [text])

  useLayoutEffect(() => {
    const it = list.current
    if (it && low.current) it.scrollTop = it.scrollHeight
  }, [chat])

  const say = (words: string) => {
    if (!words.trim() || chat.busy) return
    low.current = true
    ask(words)
    setText('')
  }

  return (
    <>
      <div
        ref={list}
        className="assist-list"
        aria-live="polite"
        onScroll={({ currentTarget: it }) => {
          low.current = it.scrollTop + it.clientHeight > it.scrollHeight - 40
        }}
      >
        {chat.lines.length ? (
          <>
            {chat.lines.map((line) => (
              <Said key={line.id} line={line} />
            ))}
            {chat.doing && <p className="said-doing">{chat.doing}</p>}
          </>
        ) : (
          <div className="assist-ideas">
            {(reading ? ONE : ANY).map((one) => (
              <button key={one} type="button" onClick={() => say(one)}>
                {one}
              </button>
            ))}
          </div>
        )}
      </div>
      <form
        className="assist-field"
        onSubmit={(event) => {
          event.preventDefault()
          say(text)
        }}
      >
        <textarea
          ref={field}
          data-ask
          rows={1}
          aria-label="Ask about your mail"
          placeholder={reading ? 'Ask about this mail' : 'Ask about your mail'}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              if (chat.busy) void engine.stopChat()
              else event.currentTarget.blur()
            }
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            say(text)
          }}
        />
        {chat.busy ? (
          <button
            type="button"
            className="assist-send"
            aria-label="Stop"
            onClick={() => void engine.stopChat()}
          >
            <i />
          </button>
        ) : (
          <button type="submit" className="assist-send" aria-label="Ask" disabled={!text.trim()}>
            <Icon name="arrow-up" size={16} />
          </button>
        )}
      </form>
    </>
  )
}

/** The sidebar on the right. It only exists while AI is on. */
export function Assist() {
  const on = useApp((s) => !!s.settings?.ai && s.accounts.length > 0 && s.route.name !== 'add')
  const open = useApp((s) => !!s.settings?.aiSide)
  const some = useApp((s) => s.chat.lines.length > 0)
  const up = useLocal()?.state === 'ready'
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(on && open))
    return () => cancelAnimationFrame(frame)
  }, [on, open])
  const [there, setThere] = useState(on)
  useEffect(() => {
    if (on) return setThere(true)
    const timer = setTimeout(() => setThere(false), 320)
    return () => clearTimeout(timer)
  }, [on])
  if (!there) return null
  return (
    <aside className="assist" aria-label="Ask" data-open={shown || undefined} inert={!shown}>
      <div>
        <Shift as="header" now={String(up && some)}>
          <strong>Ask</strong>
          {up && some && (
            <IconButton icon="plus" label="Start over" onClick={() => void engine.clearChat()} />
          )}
          <IconButton icon="settings" label="AI settings" onClick={() => openPanel('ai')} />
          <IconButton
            icon="x"
            label="Hide  ⌘J"
            onClick={() => void saveSettings({ aiSide: false })}
          />
        </Shift>
        {up ? <Talk /> : <LocalSetup />}
      </div>
    </aside>
  )
}
