import { useState, type FormEvent } from 'react'
import { CLOUDS } from '../shared/clouds.ts'
import { gigabytes, MODELS } from '../shared/models.ts'
import type { Cloud, LocalInfo } from '../shared/types.ts'
import { bridge, engine } from './engine.ts'
import { Grow } from './motion.tsx'
import { fail, get, saveSettings, toast } from './store.ts'
import { Line } from './Panel.tsx'

export const WHO: [LocalInfo['from'], string][] = [
  ['local', 'This computer'],
  ['claude', CLOUDS.claude.title],
  ['openai', CLOUDS.openai.title],
]

/** Where a question goes, in a few words. */
export const goesTo = (from: LocalInfo['from']) =>
  from === 'local' ? 'Your mail stays here' : `What you ask about goes to ${CLOUDS[from].company}`

/** The models to pick from, by the names people know them by. */
export const modelsOf = ({ from, models }: LocalInfo) =>
  from === 'local'
    ? models.map(({ name, size }) => ({
        name,
        title: MODELS.find((one) => one.name === name)?.title ?? name,
        note: gigabytes(size),
      }))
    : CLOUDS[from].models

export const titleOf = (info: LocalInfo) =>
  modelsOf(info).find((one) => one.name === info.model)?.title ?? info.model

export function pickModel({ from }: LocalInfo, name: string) {
  const { settings } = get()
  if (!settings) return
  void saveSettings(
    from === 'local' ? { aiModel: name } : { aiCloud: { ...settings.aiCloud, [from]: name } },
  )
}

/** Says what a key means before it can be used. */
export function KeySetup({ cloud }: { cloud: Cloud }) {
  const { title, company, keys } = CLOUDS[cloud]
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!key.trim() || busy) return
    setBusy(true)
    setProblem('')
    engine
      .saveKey(cloud, key)
      .then(() => {
        setKey('')
        toast(`${title} is ready`)
      })
      .catch((error: Error) => setProblem(error.message))
      .finally(() => setBusy(false))
  }
  return (
    <form className="setup" onSubmit={submit}>
      <p>
        The mail you ask about is sent to {company}, which keeps it for up to 30 days. Each question
        costs a little there, on top of a normal {title} subscription.
      </p>
      <Grow>
        <input
          type="password"
          className="key"
          aria-label={`${title} key`}
          placeholder={`Paste your ${title} key`}
          spellCheck={false}
          autoComplete="off"
          maxLength={400}
          value={key}
          onChange={(event) => {
            setKey(event.target.value)
            setProblem('')
          }}
        />
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
      </Grow>
      <div>
        <button type="submit" className="primary" disabled={!key.trim() || busy}>
          {busy ? 'Checking' : `Use ${title}`}
        </button>
        <button type="button" className="text-button" onClick={() => bridge.openExternal(keys)}>
          Get a key
        </button>
      </div>
    </form>
  )
}

export function KeyLine({ cloud }: { cloud: Cloud }) {
  const { title } = CLOUDS[cloud]
  return (
    <Line label={`${title} key`} note="Locked away on this computer">
      <button
        type="button"
        className="text-button danger"
        onClick={() =>
          void engine
            .removeKey(cloud)
            .then(() => toast('Key removed'))
            .catch(fail)
        }
      >
        Remove
      </button>
    </Line>
  )
}
