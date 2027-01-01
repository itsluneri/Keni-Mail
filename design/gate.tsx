import './gate.css'
import { lazy, Suspense, useEffect, useState } from 'react'
import type { Ask, SignIn } from '../src/shared/types.ts'
import { Dialog, Line, Switch, useLinger } from './controls.tsx'
import { openSettings, desk } from './desk.ts'
import { Glides } from './glides.tsx'
import { Menu, type At } from './menu.tsx'
import { settings } from './settings.ts'
import { Sign } from './signs.tsx'
import { source } from './source.ts'
import { store } from './store.ts'

const Locked = lazy(async () => ({ default: (await import('./locked.tsx')).Locked }))

/** What the app wants to know from whoever sits in front of it. On the design page nobody asks. */
export const gate = store<{
  /** An AI wants to do something it may not do by itself. */
  asks: Ask[]
  /** An AI app wants to use the mail for the first time. */
  signIns: SignIn[]
  /** No license, not anymore, or the days to try it are over. */
  locked: '' | 'none' | 'over' | 'ended'
  /** When the days to try it are over. */
  trial: number
  /** A license key that came along from the website and hasn’t been used yet. */
  key: string
  /** There is a new version, and this is what one can do about it. */
  update: { next: string; label: string } | undefined
  /** The menu for the text the mouse is on. */
  text: { at: At; words: string[]; editable: boolean; selected: boolean } | undefined
}>({
  asks: [],
  signIns: [],
  locked: '',
  trial: 0,
  key: '',
  update: undefined,
  text: undefined,
})

/** A click that was meant for something else should not say yes to anything. */
function useCalm(ms: number) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const done = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(done)
  }, [])
  return ready
}

export function Gate() {
  const { asks, signIns, locked, text } = gate.use()
  const signIn = useLinger(signIns[0])
  return (
    <>
      <Glides className="asking" role="status" of={asks[0]?.id} floats>
        {asks.slice(0, 1).map((ask) => (
          <Asking key={ask.id} ask={ask} more={asks.length - 1} />
        ))}
      </Glides>
      <div className="veil high" data-there={signIns.length > 0 || undefined} />
      {signIn && (
        <Dialog
          key={signIn.id}
          label={`${signIn.app} wants to use your mail`}
          wide={440}
          gone={!signIns.length}
          close={() => source.answerSignIn?.(signIn.id, null, [])}
        >
          <Entrance request={signIn} />
        </Dialog>
      )}
      {text && (
        <Menu
          label="Text"
          at={text.at}
          content={{
            sheet: text.editable
              ? [
                  ...text.words.map((word) => ({
                    label: word,
                    icon: 'check' as const,
                    run: () => source.text?.({ word }),
                  })),
                  ...(text.selected
                    ? [
                        {
                          label: 'Cut',
                          icon: 'scissors' as const,
                          hint: 'Ctrl X',
                          run: () => source.text?.('cut'),
                        },
                      ]
                    : []),
                  ...(text.selected
                    ? [
                        {
                          label: 'Copy',
                          icon: 'copy' as const,
                          hint: 'Ctrl C',
                          run: () => source.text?.('copy'),
                        },
                      ]
                    : []),
                  {
                    label: 'Paste',
                    icon: 'clipboard',
                    hint: 'Ctrl V',
                    run: () => source.text?.('paste'),
                  },
                  {
                    label: 'Select all',
                    icon: 'type',
                    hint: 'Ctrl A',
                    run: () => source.text?.('all'),
                  },
                ]
              : [{ label: 'Copy', icon: 'copy', hint: 'Ctrl C', run: () => source.text?.('copy') }],
          }}
          onClose={() => gate.save({ text: undefined })}
        />
      )}
      {locked && (
        <Suspense fallback={null}>
          <Locked why={locked} />
        </Suspense>
      )}
    </>
  )
}

/** A question from an AI, in the corner, so one can still look at the mail it is about. */
function Asking({ ask, more }: { ask: Ask; more: number }) {
  const ready = useCalm(600)
  const say = (yes: boolean) => ready && source.answerAsk?.(ask.id, yes)
  return (
    <section className="note ask-note" role="alertdialog" aria-label={ask.title}>
      <header>
        <Sign name="ask" size={14} />
        {ask.app} is asking you
        {more > 0 && <small>{more} more</small>}
      </header>
      <b>{ask.title}</b>
      {ask.lines.map((line, n) => (
        <p key={n}>{line}</p>
      ))}
      {ask.text && <blockquote>{ask.text}</blockquote>}
      <div className="deeds">
        {ask.draftId && (
          <button
            type="button"
            className="tab"
            onClick={() => {
              say(false)
              desk.open(`d${ask.draftId}`)
            }}
          >
            Open the draft
          </button>
        )}
        <span className="grow" />
        <button type="button" className="tab" onClick={() => say(false)}>
          No
        </button>
        <button type="button" className="pill" data-main onClick={() => say(true)}>
          {ask.yes}
        </button>
      </div>
    </section>
  )
}

const MAY = { on: 'By itself', ask: 'Asks you first', off: 'Never' }
const DOES = [
  ['read', 'read'],
  ['sort', 'sort'],
  ['write', 'write drafts'],
  ['send', 'send'],
  ['delete', 'delete'],
] as const

/** The first time an AI app comes, it signs in here and not in a browser. */
function Entrance({ request }: { request: SignIn }) {
  const { app, id } = request
  const { owners, may } = settings.use()
  const [off, setOff] = useState<string[]>([])
  const ready = useCalm(700)
  const say = (yes: boolean) => ready && source.answerSignIn?.(id, yes, off)
  return (
    <>
      <div className="paper">
        <header className="dialog-head">
          <h2>{app} wants to use your mail</h2>
        </header>
        <p className="help">
          It’s an app on this computer. Mail it reads goes to the company behind it.
        </p>
        {owners.map(({ address }) => (
          <Line key={address} label={address}>
            <Switch
              label={address}
              on={!off.includes(address)}
              change={(on) => setOff(on ? off.filter((one) => one !== address) : [...off, address])}
            />
          </Line>
        ))}
        <p className="help">
          {(['on', 'ask', 'off'] as const).map((level) => {
            const those = DOES.filter(([name]) => may[name] === level).map(([, word]) => word)
            return (
              those.length > 0 && (
                <span key={level}>
                  <b>{MAY[level]}:</b> {those.join(', ')}.{' '}
                </span>
              )
            )
          })}
          <button type="button" className="link" onClick={() => openSettings('ai', 'may')}>
            Change
          </button>
        </p>
      </div>
      <footer className="dialog-base">
        <button type="button" className="tab" onClick={() => say(false)}>
          Don’t allow
        </button>
        <span className="grow" />
        <button
          type="button"
          className="pill"
          data-main
          disabled={!ready || off.length === owners.length}
          onClick={() => say(true)}
        >
          Allow
        </button>
      </footer>
    </>
  )
}
