import './ask.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { markdownToHtml } from '../src/shared/markdown.ts'
import { ask, BEAT, first, forget, stop, talk, type Said } from './asks.ts'
import { Drawer, Pick } from './controls.tsx'
import { desk, opened, openSettings, ui } from './desk.ts'
import { enter } from './find-motion.ts'
import { Glides } from './glides.tsx'
import { when, whenSaid } from './letter.tsx'
import { hasLogo, Logo } from './logo.tsx'
import { post, siteOf, type Mail } from './mails.ts'
import { FADE, MOVE, still } from './motion.ts'
import { BRAINS, modelNow, modelsOf, pickModel } from './prefs.tsx'
import { settings } from './settings.ts'
import { Sign, type SignName } from './signs.tsx'
import { NEEDS } from './sorting.ts'
import { source, useThinks } from './source.ts'

/** Shows links as words only: they come from mail that nobody checked. */
const said = (text: string) => markdownToHtml(text).replace(/<\/?(a|img)\b[^>]*>/gi, '')

/** The AI on a card of its own next to the mails. It finds, sums up and writes, but it never sends or deletes
    anything. */
export function Ask() {
  const { asks } = ui.use()
  const ai = useThinks()
  return (
    <Drawer open={asks && ai} className="asks-drawer">
      <Talk />
    </Drawer>
  )
}

function Talk() {
  const { lines, busy, doing } = talk.use()
  const now = settings.use()
  const { id } = opened.use()
  // One can also ask about all mails while one of them is open.
  const [off, setOff] = useState<string>()
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // It follows the words only as long as nobody has scrolled up.
  const low = useRef(true)
  const open = desk.all().find((mail) => mail.id === id)
  const about = open && off !== open.id ? open : undefined
  useEffect(() => {
    const done = setTimeout(() => field.current?.focus({ preventScroll: true }), MOVE.duration)
    return () => clearTimeout(done)
  }, [])
  const many = useRef(lines.length)
  useLayoutEffect(() => {
    const it = list.current!
    if (low.current)
      it.scrollTo({ top: it.scrollHeight, behavior: many.current ? 'smooth' : 'auto' })
    many.current = lines.length
  }, [lines])
  const say = (words: string) => {
    low.current = true
    ask(words, about)
    setText('')
  }
  const cloud = now.brain !== 'local' && BRAINS.find(([one]) => one === now.brain)![1]
  return (
    <aside className="asks" aria-label="Ask AI">
      <header>
        <h2>Ask AI</h2>
        {lines.length > 0 && (
          <button
            type="button"
            className="tab only-icon"
            data-tip="Start over"
            aria-label="Start over"
            onClick={forget}
          >
            <Sign name="write" size={16} />
          </button>
        )}
        <button
          type="button"
          className="tab only-icon"
          data-tip="Close"
          data-deed="ask"
          aria-label="Close"
          onClick={() => ui.save({ asks: false })}
        >
          <Sign name="close" size={16} />
        </button>
      </header>
      <div
        ref={list}
        className="asks-list"
        aria-live="polite"
        onScroll={({ currentTarget: it }) => {
          low.current = it.scrollTop + it.clientHeight > it.scrollHeight - 40
        }}
      >
        {lines.length ? (
          lines.map((line, n) => (
            <Answer
              key={line.id}
              line={line}
              busy={busy && n === lines.length - 1}
              doing={doing}
              last={n === lines.length - 1}
              say={say}
            />
          ))
        ) : about ? (
          <About key={about.id} mail={about} local={!cloud && now.may.read === 'on'} say={say} />
        ) : (
          <Today key="today" say={say} />
        )}
      </div>
      <form
        className="asks-field"
        onSubmit={(e) => {
          e.preventDefault()
          say(text)
        }}
      >
        {open && (
          <button
            type="button"
            className="asks-about"
            data-off={!about || undefined}
            aria-pressed={!!about}
            data-tip={about ? 'Ask about all your mail instead' : 'Ask about this mail'}
            onClick={() => setOff(about ? open.id : undefined)}
          >
            <Sign name="mail" size={14} />
            <span>{open.subject}</span>
            <Sign name={about ? 'close' : 'plus'} size={12} />
          </button>
        )}
        <textarea
          ref={field}
          rows={1}
          aria-label="Ask about your mail"
          placeholder={
            lines.length
              ? 'Ask something else'
              : about
                ? 'Ask about this mail'
                : 'Ask about your mail'
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              if (busy) stop()
              else ui.save({ asks: false })
            }
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            say(text)
          }}
        />
        <div>
          <Pick
            label={`Model: ${modelNow()}`}
            now={modelNow()}
            content={{
              title: cloud ? `What you ask goes to ${cloud}` : 'Your mail stays on this computer',
              sheet: modelsOf(now.brain).map(({ name, title, note }) => ({
                label: title,
                hint: note,
                ...(name === now.model[now.brain] && { on: true }),
                run: () => pickModel(name),
              })),
              base: [{ label: 'AI settings', icon: 'settings', run: () => openSettings('ai') }],
            }}
          />
          <span className="grow" />
          <button
            type={busy ? 'button' : 'submit'}
            className="asks-go"
            aria-label={busy ? 'Stop' : 'Ask'}
            disabled={!busy && !text.trim()}
            data-busy={busy || undefined}
            onClick={busy ? stop : undefined}
          >
            <Sign name="arrow-up" size={16} />
            <i />
          </button>
        </div>
      </form>
    </aside>
  )
}

const greeting = () => {
  const hour = new Date().getHours()
  return hour < 5 ? 'Still up?' : hour < 12 ? 'Good morning' : hour < 18 ? 'Hello' : 'Good evening'
}
const IDEAS = [
  'What came in this week?',
  'Which deliveries are coming?',
  'Which newsletters do I get?',
]

/** What stands here before one asks: who waits, and what for. */
function Today({ say }: { say: (words: string) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => enter(box.current!, 'back', 'y'), [])
  post.use()
  const waits = source.waits()
  return (
    <div ref={box} className="asks-home">
      <h3>{greeting()}</h3>
      <p>
        {!waits.length
          ? 'Nobody waits for an answer. You’re done.'
          : waits.length === 1
            ? 'One mail waits for an answer.'
            : `${waits.length} mails wait for an answer.`}
      </p>
      <div className="asks-mails">
        {waits.slice(0, 5).map(({ mail, what }) => (
          <Found key={mail.id} mail={mail} says={what} />
        ))}
      </div>
      {waits.length > 5 && (
        <button type="button" className="tab" onClick={() => desk.go(NEEDS)}>
          See all {waits.length}
        </button>
      )}
      <span className="grow" />
      <Ideas of={IDEAS} say={say} />
    </div>
  )
}

/** The mail that is open, in a few lines. On this computer the AI reads it right away. A company only gets it once
    somebody asks for that. */
function About(props: { mail: Mail; local: boolean; say: (words: string) => void }) {
  const { mail, local, say } = props
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => enter(box.current!, 'on', 'y'), [])
  const [read, setRead] = useState<{ sum: string[]; todo: string[]; failed?: string }>()
  useEffect(() => {
    if (!local) return
    let live = true
    // One after the other: on a normal computer two at once are slower than that.
    void (async () => {
      const sum = await source.brief(mail, 'sum')
      const todo = await source.brief(mail, 'todo')
      return { sum, todo }
    })().then(
      (all) => live && setRead(all),
      (error: Error) => live && setRead({ sum: [], todo: [], failed: error.message }),
    )
    return () => {
      live = false
    }
  }, [])
  const [done, setDone] = useState<string[]>([])
  const todo = read?.todo ?? []
  return (
    <div ref={box} className="asks-home">
      <header>
        <Face mail={mail} size={32} />
        <div>
          <h3>{mail.subject}</h3>
          <p>
            {mail.who}, {whenSaid(mail.at)}
          </p>
        </div>
      </header>
      {local && (
        <Glides className="asks-short" of={!!read}>
          {read?.failed ? (
            <p key="failed">{read.failed}</p>
          ) : read ? (
            <section key="short">
              <h4>In short</h4>
              <ul>
                {read.sum.map((one) => (
                  <li key={one}>{one}</li>
                ))}
              </ul>
              {todo.length > 0 && <h4>To do</h4>}
              {todo.map((one) => (
                <button
                  key={one}
                  type="button"
                  className="asks-todo"
                  role="checkbox"
                  aria-checked={done.includes(one)}
                  onClick={() =>
                    setDone(done.includes(one) ? done.filter((it) => it !== one) : [...done, one])
                  }
                >
                  <i>
                    <Sign name="check" size={12} />
                  </i>
                  <span>{one}</span>
                </button>
              ))}
            </section>
          ) : (
            <p key="reads" className="asks-thinks" role="status">
              Reading it
            </p>
          )}
        </Glides>
      )}
      <span className="grow" />
      <Ideas
        of={[
          ...(local ? [] : ['Sum this up', 'What do I have to do?']),
          'Write an answer',
          `What else did ${first(mail)} write?`,
        ]}
        say={say}
      />
    </div>
  )
}

const SIGNS: Partial<Record<string, SignName>> = {
  'Sum this up': 'list',
  'What do I have to do?': 'check-circle',
  'Write an answer': 'reply',
  'What came in this week?': 'read',
  'Which deliveries are coming?': 'parcel',
  'Which newsletters do I get?': 'news',
  Shorter: 'scissors',
  Friendlier: 'heart',
  'More formal': 'briefcase',
}

/** One click, and it is asked. */
function Ideas({ of, say }: { of: string[]; say: (words: string) => void }) {
  return (
    <div className="asks-ideas">
      {of.map((idea) => (
        <button key={idea} type="button" className="pill" onClick={() => say(idea)}>
          <Sign name={SIGNS[idea] ?? 'search'} size={14} />
          {idea}
        </button>
      ))}
    </div>
  )
}

function Face({ mail, size }: { mail: Mail; size: number }) {
  const site = siteOf(mail)
  return hasLogo(site) ? (
    <Logo site={site} size={size} />
  ) : (
    <span className="asks-face" style={{ width: size, height: size }} aria-hidden>
      {mail.who[0]}
    </span>
  )
}

/** A mail an answer is about. */
function Found({ mail, says }: { mail: Mail; says: string }) {
  return (
    <button type="button" onClick={() => desk.open(mail.id)}>
      <Face mail={mail} size={30} />
      <span>
        <b>{mail.who}</b>
        <time>{when(mail.at).replace(/^Today, |, .*/, '')}</time>
        <small>{says}</small>
      </span>
    </button>
  )
}

/** All words have their place from the start, so nothing jumps, and come in one after the other. */
function Words({ text, fresh }: { text: string; fresh: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const html = useMemo(() => said(text), [text])
  useLayoutEffect(() => {
    if (!fresh || still()) return
    const walk = document.createTreeWalker(box.current!, NodeFilter.SHOW_TEXT)
    const all: Text[] = []
    while (walk.nextNode()) all.push(walk.currentNode as Text)
    let nth = 0
    for (const words of all) {
      if (!words.data.trim()) continue
      const line = words.parentElement!.closest('li')
      if (line && !line.style.animationDelay) line.style.animationDelay = `${nth * BEAT}ms`
      words.replaceWith(
        ...words.data.split(/(?<=\s)/).map((word) => {
          const one = document.createElement('span')
          one.className = 'word'
          one.style.animationDelay = `${nth++ * BEAT}ms`
          one.textContent = word
          return one
        }),
      )
    }
  }, [html])
  return <div ref={box} className="prose" dangerouslySetInnerHTML={{ __html: html }} />
}

function Answer(props: {
  line: Said
  busy: boolean
  /** What it does right now. */
  doing: string | undefined
  last: boolean
  say: (words: string) => void
}) {
  const { line, busy, last, say } = props
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (still()) return
    box.current!.animate({ translate: ['0 12px', '0 0'] }, MOVE)
    box.current!.animate({ opacity: [0, 1] }, FADE)
  }, [])
  if (line.mine)
    return (
      <div ref={box} className="asks-mine">
        {line.text}
      </div>
    )
  const { reply } = line
  const mails = (line.mails ?? []).flatMap(({ id, says }) => {
    const mail = desk.all().find((one) => one.id === id)
    return mail ? [{ mail, says }] : []
  })
  return (
    <div ref={box}>
      <Glides className="answer" of={[!line.text, busy, last].join()}>
        {!line.text ? (
          <p key="thinks" className={line.failed ? undefined : 'asks-thinks'} role="status">
            {line.failed ?? (props.doing || 'Looking through your mail')}
          </p>
        ) : (
          <Words key="words" text={line.text} fresh={busy && !source.live} />
        )}
        {!busy && mails.length > 0 && (
          <div key="mails" className="asks-mails">
            {mails.map(({ mail, says }) => (
              <Found key={mail.id} mail={mail} says={says} />
            ))}
          </div>
        )}
        {!busy && !!line.text && (
          <div key="deeds" className="deeds">
            {line.draft && (
              <button
                type="button"
                className="pill"
                data-main
                onClick={() => desk.open(`d${line.draft}`)}
              >
                <Sign name="drafts" size={16} />
                Open the draft
              </button>
            )}
            {reply && (
              <button
                type="button"
                className="pill"
                data-main
                onClick={() => desk.answer(reply.to, reply.words)}
              >
                <Sign name="reply" size={16} />
                Open as reply
              </button>
            )}
            <button
              type="button"
              className="tab only-icon"
              data-tip="Copy"
              aria-label="Copy"
              onClick={() => {
                source.copy(reply?.words ?? line.text)
                desk.say({ text: 'Copied', icon: 'check' })
              }}
            >
              <Sign name="copy" size={16} />
            </button>
          </div>
        )}
        {!busy && last && !!line.next?.length && <Ideas key="next" of={line.next} say={say} />}
      </Glides>
    </div>
  )
}
