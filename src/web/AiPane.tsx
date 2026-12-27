import { useEffect, useState } from 'react'
import type { Ability, AiInfo, Allow } from '../shared/types.ts'
import { engine, onEngine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Fold } from './motion.tsx'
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
  if (!settings) return null
  const { ai, aiMay, aiHidden } = settings
  const seen = accounts.filter((one) => !aiHidden.includes(one.id)).length
  const able = !info || !!info.command
  return (
    <>
      <Head title="AI access" back="main" />
      <div className="panel-part">
        <Line
          label="Let AI apps use Mono Mail"
          note={able ? 'Mail they read goes to the AI’s company' : 'Not on Windows yet'}
        >
          {able && (
            <Switch
              label="Let AI apps use Mono Mail"
              on={ai}
              onChange={(on) => void saveSettings({ ai: on })}
            />
          )}
        </Line>
        {ai && info?.problem && <p className="help problem">{info.problem}</p>}
      </div>
      <Fold open={ai && able}>
        <div className="panel-part joined">
          <button
            type="button"
            className="setting link-row"
            onClick={() => set({ panel: 'ai-apps' })}
          >
            <span>Connect an app</span>
            <small>{info?.apps.join(', ')}</small>
            <Icon name="chevron-right" size={14} />
          </button>
          {accounts.length > 1 && (
            <button
              type="button"
              className="setting link-row"
              onClick={() => set({ panel: 'ai-accounts' })}
            >
              <span>Accounts they can see</span>
              <small>{seen === accounts.length ? 'All' : `${seen} of ${accounts.length}`}</small>
              <Icon name="chevron-right" size={14} />
            </button>
          )}
        </div>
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
      </Fold>
    </>
  )
}

export function AiAccounts() {
  const accounts = useApp((s) => s.accounts)
  const hidden = useApp((s) => s.settings?.aiHidden) ?? []
  return (
    <>
      <Head title="Accounts they can see" back="ai" />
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

const quoted = (path: string) => `'${path.replaceAll("'", `'\\''`)}'`

export function AiApps() {
  const [info, setInfo] = useInfo()
  if (!info) return <Head title="Connect an app" back="ai" />
  const { command, desktop, apps } = info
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
      <Head title="Connect an app" back="ai" />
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
                `claude mcp add --scope user mono-mail -- ${quoted(command)}`,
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
                JSON.stringify({ mcpServers: { 'mono-mail': { command, args: [] } } }, null, 2),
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
          {apps.length ? `Connected now: ${apps.join(', ')}` : 'Nothing is connected right now.'}
        </p>
      </div>
    </>
  )
}
