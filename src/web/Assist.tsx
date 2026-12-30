import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { markdownToHtml } from '../shared/markdown.ts'
import { CLOUDS } from '../shared/clouds.ts'
import { gigabytes, MODELS } from '../shared/models.ts'
import type { ChatLine, LocalInfo, Thread } from '../shared/types.ts'
import { goesTo, KeySetup, modelsOf, pickModel, titleOf } from './Cloud.tsx'
import { openDraft, replyWith } from './compose.ts'
import { bridge, engine } from './engine.ts'
import { Dots } from './Dots.tsx'
import { Icon, type IconName } from './icons.tsx'
import { Shift, Unfold } from './motion.tsx'
import {
  copy,
  fail,
  get,
  openPanel,
  openThread,
  saveSettings,
  set,
  toast,
  useApp,
} from './store.ts'
import { IconButton, Menu } from './ui.tsx'

const LOOK = 3000

/** Accounts the user hid from the AI get no help from it either. */
const helps = ({ settings, local }: ReturnType<typeof get>, accountId?: number) =>
  !!settings?.ai &&
  local?.state === 'ready' &&
  !(accountId !== undefined && settings.aiHidden.includes(accountId))

export const isReady = (accountId?: number) => helps(get(), accountId)

export const useReady = (accountId?: number) => useApp((s) => helps(s, accountId))

let found: LocalInfo | null = null

/** The AI as it was last found. Turning it off keeps this, so nothing vanishes while it folds away. */
export const useLocal = () =>
  useApp(({ local }) => {
    if (local && local.state !== 'off' && local.state !== 'looking') found = local
    if (local?.state === 'looking' && local.from !== found?.from) found = null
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

export function LocalSetup({ sidebar }: { sidebar?: boolean }) {
  const now = useApp((s) => s.local?.state ?? 'looking')
  useLooking(now === 'looking' || now === 'missing' || now === 'empty')
  const latest = useLocal()
  const last = useRef(latest)
  if (latest?.state !== 'ready') last.current = latest
  const local = last.current
  if (!local || local.state === 'ready') return null
  const { state, from } = local
  if (from !== 'local') return <KeySetup key={from} cloud={from} />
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
          <small>Open it once. Keni Mail does the rest.</small>
          {sidebar && (
            <button type="button" className="text-button" onClick={() => openPanel('ai')}>
              Use Claude or ChatGPT instead
            </button>
          )}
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
      <p>Pick a model. Bigger ones answer better but need more memory.</p>
      {local.problem && <p className="problem">{local.problem}</p>}
      <ModelList />
    </div>
  )
}

/** Sizes to download, and the ones that are here already. */
export function ModelList() {
  const local = useLocal()
  if (!local) return null
  if (local.from !== 'local')
    return (
      <ul className="models">
        {CLOUDS[local.from].models.map(({ name, title, note }) => (
          <li key={name}>
            <span>
              {title}
              <em>{note[0]?.toUpperCase() + note.slice(1)}</em>
            </span>
            {local.model === name ? (
              <Icon name="check" size={16} />
            ) : (
              <button
                type="button"
                className="text-button strong"
                onClick={() => pickModel(local, name)}
              >
                Use
              </button>
            )}
          </li>
        ))}
      </ul>
    )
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

function Said({ line, busy }: { line: ChatLine; busy: boolean }) {
  if (line.mine) return <h3 className="asked">{line.text}</h3>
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
            <button
              key={mail.id}
              type="button"
              className="said-mail"
              onClick={() => void openThread(mail.id, 0)}
            >
              <strong>{mail.from}</strong>
              <span>{mail.subject || 'No subject'}</span>
            </button>
          ))}
        </div>
      )}
      {!busy && (
        <div className="said-foot">
          {line.draftId && (
            <button
              type="button"
              className="soft-button"
              onClick={() => void openDraft(line.draftId)}
            >
              <Icon name="edit" size={16} />
              Open the draft
            </button>
          )}
          <IconButton
            icon="copy"
            label="Copy the answer"
            onClick={() => void copy(line.text, 'Answer copied')}
          />
        </div>
      )}
    </div>
  )
}

type Idea = [IconName, string]
const ANY: Idea[] = [
  ['reply', 'What needs me today?'],
  ['inbox', 'What came in this week?'],
  ['cart', 'Which deliveries are coming?'],
]
const ONE: Idea[] = [
  ['list', 'Sum this up'],
  ['check-circle', 'What do I have to do here?'],
  ['edit', 'Write an answer'],
]

/** Which model answers, next to the button that sends the question. */
function ModelPick() {
  const local = useLocal()
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  if (!local) return null
  return (
    <>
      <button
        ref={button}
        type="button"
        className="pick-from"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${titleOf(local)}`}
        onClick={() => setOpen(true)}
      >
        <span>{titleOf(local)}</span>
        <Icon name="chevron-down" size={14} />
      </button>
      {open && button.current && (
        <Menu
          anchor={button.current}
          onClose={() => setOpen(false)}
          items={[
            { title: 'Model' },
            ...modelsOf(local).map(({ name, title, note }) => ({
              label: title,
              hint: note,
              current: name === local.model,
              run: () => pickModel(local, name),
            })),
            'line' as const,
            { label: 'AI settings', icon: 'settings' as const, run: () => openPanel('ai') },
          ]}
        />
      )}
    </>
  )
}

function Talk() {
  const chat = useApp((s) => s.chat)
  const reading = useApp(
    (s) =>
      s.route.name === 'thread' && !(s.thread && s.settings?.aiHidden.includes(s.thread.accountId)),
  )
  const from = useLocal()?.from ?? 'local'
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
        data-blank={!chat.lines.length || undefined}
        aria-live="polite"
        onScroll={({ currentTarget: it }) => {
          low.current = it.scrollTop + it.clientHeight > it.scrollHeight - 40
        }}
      >
        {chat.lines.length ? (
          <>
            {chat.lines.map((line, n) => (
              <Said key={line.id} line={line} busy={chat.busy && n === chat.lines.length - 1} />
            ))}
            {chat.doing && (
              <p className="said-doing">
                <span aria-hidden>
                  <i />
                  <i />
                  <i />
                </span>
                {chat.doing}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="assist-blank">
              <Dots icon={reading ? 'mail-open' : 'mail'} small />
              <strong>{reading ? 'Ask about this mail' : 'Ask about your mail'}</strong>
              <p>
                {from === 'local'
                  ? 'It runs on this computer, so your mail stays here.'
                  : `${goesTo(from)}.`}
              </p>
            </div>
            <div className="menu assist-ideas">
              {(reading ? ONE : ANY).map(([icon, one]) => (
                <button key={one} type="button" className="menu-item" onClick={() => say(one)}>
                  <Icon name={icon} size={16} />
                  <span>{one}</span>
                </button>
              ))}
            </div>
          </>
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
          placeholder={chat.lines.length ? 'Ask something else' : 'Your question'}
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
        <div className="assist-foot">
          <ModelPick />
          <Unfold side open={reading}>
            <small>Sees this mail</small>
          </Unfold>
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
        </div>
      </form>
    </>
  )
}

/** What is missing before the first question, in place of the questions. */
function Start() {
  if (!useLocal()) return null
  return (
    <div className="assist-list assist-start">
      <div className="assist-blank">
        <Dots icon="mail" small />
        <strong>Set up the AI</strong>
      </div>
      <LocalSetup sidebar />
    </div>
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
        <Shift as="header" now={`${up} ${some}`}>
          <strong>Ask</strong>
          {up && some && (
            <IconButton icon="plus" label="Start over" onClick={() => void engine.clearChat()} />
          )}
          {!up && (
            <IconButton icon="settings" label="AI settings" onClick={() => openPanel('ai')} />
          )}
          <IconButton
            icon="x"
            label="Hide  ⌘J"
            onClick={() => void saveSettings({ aiSide: false })}
          />
        </Shift>
        <div className="assist-page">{up ? <Talk /> : <Start />}</div>
      </div>
    </aside>
  )
}
