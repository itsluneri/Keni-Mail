import { useEffect, useState } from 'react'
import type { Ability, AiInfo, Allow } from '../shared/types.ts'
import { LocalSetup, ModelList, useLocal } from './Assist.tsx'
import { goesTo, KeyLine, titleOf, WHO } from './Cloud.tsx'
import { bridge, engine, onEngine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Fold, Grow, Unfold } from './motion.tsx'
import { Head, Line } from './Panel.tsx'
import { copy, fail, saveSettings, set, toast, useApp } from './store.ts'
import { Choice, Switch } from './ui.tsx'

export const MAY: [Ability, string][] = [
  ['read', 'Read and search'],
  ['sort', 'Sort and snooze'],
  ['write', 'Write drafts'],
  ['send', 'Send mail'],
  ['delete', 'Delete mail'],
  ['files', 'Save and attach files'],
  ['setup', 'Change settings'],
]
export const LEVELS: [Allow, string][] = [
  ['off', 'Off'],
  ['ask', 'Ask'],
  ['on', 'Allow'],
]

let known: AiInfo | null = null

function useInfo() {
  const [info, setInfo] = useState(known)
  useEffect(() => {
    let live = true
    const load = () =>
      void engine.ai().then((next) => {
        known = next
        if (live) setInfo(next)
      })
    load()
    const off = onEngine((event) => {
      if (event.type === 'apps' || event.type === 'settings') load()
    })
    return () => {
      live = false
      off()
    }
  }, [])
  return [info, setInfo] as const
}

export function AiPane() {
  const settings = useApp((s) => s.settings)
  const accounts = useApp((s) => s.accounts)
  const [info] = useInfo()
  const found = useLocal()
  if (!settings) return null
  const { ai, aiFrom, aiHidden, aiAhead, aiAheadCloud, aiSide } = settings
  const local = found?.from === aiFrom ? found : null
  const here = aiFrom === 'local'
  const seen = accounts.filter((one) => !aiHidden.includes(one.id)).length
  return (
    <>
      <Head title="AI" back="main" />
      <div className="panel-part">
        <Line label="Use AI" note="Off means no AI anywhere in the app">
          <Switch label="Use AI" on={ai} onChange={(on) => void saveSettings({ ai: on })} />
        </Line>
      </div>
      <Fold open={ai}>
        <div className="panel-part" data-stands-for="Model">
          <Line label="Who answers" note={goesTo(aiFrom)}>
            <Choice
              label="Who answers"
              value={aiFrom}
              options={WHO}
              onChange={(from) => void saveSettings({ aiFrom: from })}
            />
          </Line>
          <Unfold open={!!local && local.state !== 'ready'}>
            <Grow>
              <LocalSetup />
            </Grow>
          </Unfold>
          <Unfold open={local?.state === 'ready'}>
            <button
              type="button"
              className="setting link-row"
              onClick={() => set({ panel: 'ai-models' })}
            >
              <span>Model</span>
              <small>{local ? titleOf(local) : ''}</small>
              <Icon name="chevron-right" size={14} />
            </button>
          </Unfold>
          <Unfold open={!here && local?.state === 'ready'}>
            {!here && <KeyLine cloud={aiFrom} />}
          </Unfold>
        </div>
        <div className="panel-part">
          <Line
            label="Look at new mail"
            note={
              here
                ? 'For priorities, labels and reminders'
                : 'For priorities and labels. Sends every new mail there'
            }
          >
            <Switch
              label="Look at new mail"
              on={here ? aiAhead : aiAheadCloud}
              onChange={(on) => void saveSettings(here ? { aiAhead: on } : { aiAheadCloud: on })}
            />
          </Line>
          <Line label="Show the sidebar">
            <Switch
              label="Show the sidebar"
              on={aiSide}
              onChange={(on) => void saveSettings({ aiSide: on })}
            />
          </Line>
        </div>
        <div className="panel-part">
          <button
            type="button"
            className="setting link-row"
            onClick={() => set({ panel: 'ai-apps' })}
          >
            <span>Connect other AI apps</span>
            <small>{info?.apps.join(', ')}</small>
            <Icon name="chevron-right" size={14} />
          </button>
          <button
            type="button"
            className="setting link-row"
            onClick={() => set({ panel: 'ai-may' })}
          >
            <span>What it may do</span>
            <small />
            <Icon name="chevron-right" size={14} />
          </button>
          {accounts.length > 1 && (
            <button
              type="button"
              className="setting link-row"
              onClick={() => set({ panel: 'ai-accounts' })}
            >
              <span>Accounts it can see</span>
              <small>{seen === accounts.length ? 'All' : `${seen} of ${accounts.length}`}</small>
              <Icon name="chevron-right" size={14} />
            </button>
          )}
        </div>
      </Fold>
    </>
  )
}

export function MayRows() {
  const aiMay = useApp((s) => s.settings?.aiMay)
  if (!aiMay) return null
  return MAY.map(([key, label]) => (
    <Line key={key} label={label}>
      <Choice
        label={label}
        value={aiMay[key]}
        options={LEVELS}
        onChange={(level) => void saveSettings({ aiMay: { ...aiMay, [key]: level } })}
      />
    </Line>
  ))
}

export function AiMay() {
  return (
    <>
      <Head title="What it may do" back="ai" />
      <div className="panel-part">
        <MayRows />
      </div>
      <div className="panel-foot">
        <p className="help">The sidebar never sends or deletes mail. Other AI apps can ask to.</p>
      </div>
    </>
  )
}

export function AiModels() {
  const here = useApp((s) => s.settings?.aiFrom === 'local')
  return (
    <>
      <Head title="Model" back="ai" />
      <div className="panel-part">
        <ModelList />
      </div>
      <div className="panel-foot">
        <p className="help">
          {here
            ? 'Bigger ones answer better but need more memory.'
            : 'Better ones cost more for each question.'}
        </p>
      </div>
    </>
  )
}

export function AiAccounts() {
  const accounts = useApp((s) => s.accounts)
  const hidden = useApp((s) => s.settings?.aiHidden) ?? []
  return (
    <>
      <Head title="Accounts it can see" back="ai" />
      <div className="panel-part">
        {accounts.map(({ id, email }) => (
          <Line key={id} label={email}>
            <Switch
              label={email}
              on={!hidden.includes(id)}
              onChange={(on) => {
                const rest = hidden.filter((one) => one !== id)
                void saveSettings({ aiHidden: on ? rest : [...rest, id] })
              }}
            />
          </Line>
        ))}
      </div>
    </>
  )
}

/** One AI app that signed in: which accounts it sees, and a way out. */
export function AiAppPane({ app }: { app: string }) {
  const accounts = useApp((s) => s.accounts)
  const never = useApp((s) => s.settings?.aiHidden) ?? []
  const apps = useApp((s) => s.settings?.aiApps)
  const mine = apps?.[app]
  if (!apps || !mine) return <Head title={app} back="ai-apps" />
  const { ok, hidden } = mine
  return (
    <>
      <Head title={app} back="ai-apps" />
      {ok ? (
        <div className="panel-part">
          {accounts.map(({ id, email }) => (
            <Line key={id} label={email}>
              {never.includes(id) ? (
                <small>Off for all AI</small>
              ) : (
                <Switch
                  label={email}
                  on={!hidden.includes(id)}
                  onChange={(on) => {
                    const rest = hidden.filter((one) => one !== id)
                    void saveSettings({
                      aiApps: { ...apps, [app]: { ok, hidden: on ? rest : [...rest, id] } },
                    })
                  }}
                />
              )}
            </Line>
          ))}
        </div>
      ) : (
        <div className="panel-part padded">
          <p className="help">You said no to this app, so it can’t see any mail.</p>
        </div>
      )}
      <div className="panel-foot">
        <button
          type="button"
          className={ok ? 'text-button danger' : 'text-button strong'}
          onClick={() => {
            set({ panel: 'ai-apps' })
            void engine.signOut(app).catch(fail)
          }}
        >
          {ok ? 'Sign out' : 'Let it ask again'}
        </button>
      </div>
    </>
  )
}

function SignedIn({ now }: { now: string[] }) {
  const apps = useApp((s) => s.settings?.aiApps) ?? {}
  const count = useApp((s) => s.accounts.length)
  const never = useApp((s) => s.settings?.aiHidden) ?? []
  const names = [...new Set([...Object.keys(apps), ...now])]
  return (
    <Unfold open={names.length > 0}>
      <div className="panel-part">
        {names.map((name) => {
          const one = apps[name]
          const sees = count - new Set([...never, ...(one?.hidden ?? [])]).size
          return one ? (
            <button
              key={name}
              type="button"
              className="setting link-row"
              onClick={() => set({ panel: `ai-app:${name}` })}
            >
              <span>{name}</span>
              <small>
                {!one.ok ? 'Not allowed' : sees === count ? 'Signed in' : `${sees} of ${count}`}
              </small>
              <Icon name="chevron-right" size={14} />
            </button>
          ) : (
            <Line key={name} label={name}>
              <button
                type="button"
                className="text-button strong"
                onClick={() => {
                  set({ panel: null })
                  void engine.askSignIn(name).catch(fail)
                }}
              >
                Sign in
              </button>
            </Line>
          )
        })}
      </div>
    </Unfold>
  )
}

const WINDOWS = bridge.platform === 'win32'
const quoted = (text: string) => (WINDOWS ? `"${text}"` : `'${text.replaceAll("'", `'\\''`)}'`)

export function AiApps() {
  const [info, setInfo] = useInfo()
  if (!info) return <Head title="Connect other AI apps" back="ai" />
  const { command, args, desktop, apps, problem } = info
  const join = (on: boolean) =>
    void engine
      .connectDesktop(on)
      .then(() => engine.ai())
      .then((next) => {
        setInfo(next)
        toast(on ? 'Added. Quit Claude and open it again, then sign it in here.' : 'Removed')
      })
      .catch(fail)
  return (
    <>
      <Head title="Connect other AI apps" back="ai" />
      <SignedIn now={apps} />
      <div className="panel-part">
        <Line
          label="Claude"
          note={desktop === 'missing' ? 'Not on this computer' : 'The desktop app'}
        >
          {desktop !== 'missing' && (
            <button
              type="button"
              className="text-button strong"
              onClick={() => join(desktop === 'no')}
            >
              {desktop === 'no' ? 'Add' : 'Remove'}
            </button>
          )}
        </Line>
        <Line label="Claude Code" note="Paste it into a terminal">
          <button
            type="button"
            className="text-button strong"
            onClick={() =>
              void copy(
                [
                  `claude mcp add --scope user keni-mail ${WINDOWS ? '"--"' : '--'}`,
                  ...[command, ...args].map((one) => (/^[\w.-]+$/.test(one) ? one : quoted(one))),
                ].join(' '),
                'Command copied',
              )
            }
          >
            Copy command
          </button>
        </Line>
        <Line label="Other apps" note="Paste it into their MCP settings">
          <button
            type="button"
            className="text-button strong"
            onClick={() =>
              void copy(
                JSON.stringify({ mcpServers: { 'keni-mail': { command, args } } }, null, 2),
                'Setup copied',
              )
            }
          >
            Copy setup
          </button>
        </Line>
      </div>
      <div className="panel-foot">
        <p className="help">
          {problem ||
            'The first time an app connects, Keni Mail asks you to sign it in. No browser needed.'}
        </p>
      </div>
    </>
  )
}
