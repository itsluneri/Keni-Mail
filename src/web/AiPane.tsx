import { useEffect, useState } from 'react'
import type { Ability, AiInfo, Allow } from '../shared/types.ts'
import { MODELS } from '../shared/models.ts'
import { LocalSetup, ModelList, useLocal } from './Assist.tsx'
import { bridge, engine, onEngine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Fold, Unfold } from './motion.tsx'
import { Head, Line } from './Panel.tsx'
import { copy, fail, saveSettings, set, toast, useApp } from './store.ts'
import { Choice, Switch } from './ui.tsx'

const MAY: [Ability, string][] = [
  ['read', 'Read and search'],
  ['sort', 'Sort and snooze'],
  ['write', 'Write drafts'],
  ['send', 'Send mail'],
  ['delete', 'Delete mail'],
  ['files', 'Save and attach files'],
  ['setup', 'Change settings'],
]
const LEVELS: [Allow, string][] = [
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
  const local = useLocal()
  if (!settings) return null
  const { ai, aiHidden, aiAhead, aiSide } = settings
  const seen = accounts.filter((one) => !aiHidden.includes(one.id)).length
  const model = MODELS.find((one) => one.name === local?.model)?.title ?? local?.model
  return (
    <>
      <Head title="AI" back="main" />
      <div className="panel-part">
        <Line label="Use AI" note="Off means no AI anywhere in the app">
          <Switch label="Use AI" on={ai} onChange={(on) => void saveSettings({ ai: on })} />
        </Line>
      </div>
      <Fold open={ai}>
        <Unfold open={!!local && local.state !== 'ready'}>
          <div className="panel-part">
            <LocalSetup />
          </div>
        </Unfold>
        <div className="panel-part">
          <Unfold open={local?.state === 'ready'}>
            <button
              type="button"
              className="setting link-row"
              onClick={() => set({ panel: 'ai-models' })}
            >
              <span>Model on this computer</span>
              <small>{model}</small>
              <Icon name="chevron-right" size={14} />
            </button>
          </Unfold>
          <Line label="Look at new mail" note="For priorities, labels and reminders">
            <Switch
              label="Look at new mail"
              on={aiAhead}
              onChange={(on) => void saveSettings({ aiAhead: on })}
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
        <div className="panel-part joined">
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

export function AiMay() {
  const aiMay = useApp((s) => s.settings?.aiMay)
  if (!aiMay) return null
  return (
    <>
      <Head title="What it may do" back="ai" />
      <div className="panel-part">
        {MAY.map(([key, label]) => (
          <Line key={key} label={label}>
            <Choice
              label={label}
              value={aiMay[key]}
              options={LEVELS}
              onChange={(level) => void saveSettings({ aiMay: { ...aiMay, [key]: level } })}
            />
          </Line>
        ))}
      </div>
      <div className="panel-foot">
        <p className="help">The sidebar never sends or deletes mail. Other AI apps can ask to.</p>
      </div>
    </>
  )
}

export function AiModels() {
  return (
    <>
      <Head title="Model" back="ai" />
      <div className="panel-part">
        <ModelList />
      </div>
      <div className="panel-foot">
        <p className="help">Bigger ones answer better but need more memory.</p>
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
        toast(on ? 'Added. Quit that app and open it again.' : 'Removed')
      })
      .catch(fail)
  return (
    <>
      <Head title="Connect other AI apps" back="ai" />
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
                  `claude mcp add --scope user mono-mail ${WINDOWS ? '"--"' : '--'}`,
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
                JSON.stringify({ mcpServers: { 'mono-mail': { command, args } } }, null, 2),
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
            (apps.length ? `Connected now: ${apps.join(', ')}. ` : '') +
              'Mail that these apps read goes to the company behind them.'}
        </p>
      </div>
    </>
  )
}
