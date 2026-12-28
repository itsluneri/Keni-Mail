import { useEffect, useRef, useState } from 'react'
import type { Ability, SignIn as Request } from '../shared/types.ts'
import { LEVELS, MAY, MayRows } from './AiPane.tsx'
import { engine } from './engine.ts'
import icon from './icon.png'
import { Icon } from './icons.tsx'
import { Grow, Unfold, useLeave } from './motion.tsx'
import { Line } from './Panel.tsx'
import { fail, set, toast, useApp } from './store.ts'
import { Switch } from './ui.tsx'

/** Long enough that a click meant for something else doesn’t let an app in. */
const CALM = 700

const list = (words: string[]) =>
  words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : (words[0] ?? '')

function May() {
  const aiMay = useApp((s) => s.settings?.aiMay)
  const [change, setChange] = useState(false)
  if (!aiMay) return null
  const those = (level: string) =>
    list(MAY.filter(([key]) => aiMay[key as Ability] === level).map(([, label]) => lower(label)))
  return (
    <>
      <div className="signin-may">
        <div>
          {LEVELS.toReversed().map(
            ([level]) =>
              those(level) && (
                <p key={level}>
                  <b>{SAID[level]}</b> {those(level)}
                </p>
              ),
          )}
        </div>
        <button
          type="button"
          className="text-button strong"
          aria-expanded={change}
          onClick={() => setChange(!change)}
        >
          {change ? 'Done' : 'Change'}
        </button>
      </div>
      <Unfold open={change}>
        <div className="signin-rows">
          <MayRows />
        </div>
      </Unfold>
    </>
  )
}

const SAID = { on: 'By itself:', ask: 'Asks you first:', off: 'Never:' }
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

function Page({ request, more }: { request: Request; more: number }) {
  const box = useRef<HTMLElement>(null)
  const every = useApp((s) => s.accounts)
  const never = useApp((s) => s.settings?.aiHidden) ?? []
  const [off, setOff] = useState<number[]>([])
  const [ready, setReady] = useState(false)
  useLeave(box)
  const accounts = every.filter((one) => !never.includes(one.id))
  const none = accounts.every((one) => off.includes(one.id))
  const { app } = request

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), CALM)
    box.current?.focus()
    return () => clearTimeout(timer)
  }, [])

  const say = (yes: boolean | null) => {
    if (!ready) return
    set({ signIns: [] })
    engine.answerSignIn(request.id, yes, off).then(() => {
      if (yes) toast(`${app} is signed in`)
      if (yes === false) toast(`${app} stays out`)
    }, fail)
  }

  return (
    <section
      ref={box}
      className="signin"
      role="dialog"
      aria-modal
      aria-label={`${app} wants to use your mail`}
      tabIndex={-1}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape') say(null)
      }}
    >
      <div className="column form">
        <div className="signin-pair" aria-hidden>
          <span>
            <Icon name="ask" size={24} />
          </span>
          <i />
          <i />
          <i />
          <img src={icon} alt="" width={48} height={48} draggable={false} />
        </div>
        <h1>{app} wants to use your mail</h1>
        <p className="intro">
          It’s an app on this computer. Mail it reads goes to the company behind it.
        </p>
        <div className="tray">
          <Grow>
            <div className="paper looks">
              {accounts.map(({ id, email }) => (
                <Line key={id} label={email}>
                  <Switch
                    label={email}
                    on={!off.includes(id)}
                    onChange={(on) => setOff(on ? off.filter((one) => one !== id) : [...off, id])}
                  />
                </Line>
              ))}
              <May />
            </div>
          </Grow>
          <div className="tray-foot form-foot">
            <button
              type="button"
              className="text-button"
              disabled={!ready}
              onClick={() => say(null)}
            >
              Not now
            </button>
            <span>{more > 0 && `${more} more after this`}</span>
            <button
              type="button"
              className="text-button"
              disabled={!ready}
              onClick={() => say(false)}
            >
              Don’t allow
            </button>
            <button
              type="button"
              className="primary"
              disabled={!ready || none}
              onClick={() => say(true)}
            >
              Allow
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

/** An AI app that connects for the first time signs in here, not in a browser. */
export function SignIn() {
  const all = useApp((s) => s.signIns)
  const there = useApp((s) => s.accounts.length > 0 && !s.welcome)
  const [first] = all
  return first && there ? <Page key={first.id} request={first} more={all.length - 1} /> : null
}
