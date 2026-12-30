import { useLayoutEffect, useRef, useState } from 'react'
import { isAway, type Away } from '../shared/away.ts'
import { ADDRESS } from '../shared/draft.ts'
import type { Account } from '../shared/types.ts'
import { Field } from './AddAccount.tsx'
import { engine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Shift, Unfold } from './motion.tsx'
import { Head, Line, Way } from './Panel.tsx'
import { fail, useApp } from './store.ts'
import { DayPick, IconButton, Switch } from './ui.tsx'

const DAY = 86_400_000
const DEFAULT = 'Hi,\n\nI’m away right now. I’ll answer when I’m back.'

const short = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0)
/** The day after, at midnight, also when the clocks change. */
const after = (day: number) => midnight(day + DAY + 7_200_000)

export function awayNote(away: Away) {
  if (!away.on || (away.until && away.until <= Date.now())) return 'Off'
  if (away.from > Date.now()) return `From ${short.format(away.from)}`
  return away.until ? `Until ${short.format(away.until - 1)}` : 'On'
}

export function AliasesPane({ account }: { account: Account }) {
  const [address, setAddress] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const save = (aliases: Account['aliases']) =>
    Promise.resolve(engine.updateAccount(account.id, { aliases }))
  const ready = ADDRESS.test(address.trim())
  const list: Account['aliases'] = [
    ...account.aliases,
    ...account.waiting.map((one) => ({ name: '', address: one })),
  ]
  return (
    <>
      <Head title="Other addresses" back={account.id} />
      {list.length > 0 && (
        <Shift className="panel-part box-list" now={list.map((one) => one.address).join()}>
          {list.map((one) => {
            const { address: it, by } = one
            const waits = account.waiting.includes(it)
            if (by) return <Way key={it} to={`address:${it}`} label={it} note="At Cloudflare" />
            return (
              <div key={it} className="setting box-row">
                <span>
                  {it}
                  {waits ? (
                    <em>Click the link Cloudflare mailed you</em>
                  ) : (
                    one.name && <em>{one.name}</em>
                  )}
                </span>
                <span className="line-end">
                  <IconButton
                    label={`Remove ${it}`}
                    onClick={() =>
                      void (
                        waits
                          ? engine.dropAddress(account.id, it)
                          : save(account.aliases.filter((other) => other !== one))
                      ).catch(fail)
                    }
                  >
                    <Icon name="x" size={14} />
                  </IconButton>
                </span>
              </div>
            )
          })}
        </Shift>
      )}
      <form
        className="panel-part padded"
        onSubmit={(event) => {
          event.preventDefault()
          if (!ready) return
          setError('')
          save([...account.aliases, { name, address }]).then(
            () => {
              setAddress('')
              setName('')
            },
            (problem: Error) => setError(problem.message),
          )
        }}
      >
        <Field label="Address">
          <input
            autoFocus={!account.aliases.length}
            spellCheck={false}
            value={address}
            placeholder={`info@${account.email.split('@')[1] ?? 'example.com'}`}
            onChange={(event) => setAddress(event.target.value)}
          />
        </Field>
        <Field label="Name">
          <input
            value={name}
            placeholder={account.name || 'Your name'}
            onChange={(event) => setName(event.target.value)}
          />
          <button type="submit" className="text-button strong late" disabled={!ready}>
            Add
          </button>
        </Field>
        <Unfold open={!!error}>
          <p className="help problem">{error}</p>
        </Unfold>
        <p className="help">
          {account.provider === 'gmail'
            ? 'Add it in Gmail first, under “Send mail as”. Otherwise Gmail puts your main address back.'
            : 'It has to belong to this mailbox. Pick it next to “From” when you write.'}
        </p>
      </form>
    </>
  )
}

export function AwayPane({ account }: { account: Account }) {
  const kept = account.away
  const [text, setText] = useState(kept.text || DEFAULT)
  const [subject, setSubject] = useState(kept.subject)
  const latest = useRef(kept)
  latest.current = kept
  const save = (patch: Partial<Away> = {}) => {
    const away = { ...latest.current, text, subject, ...patch }
    latest.current = away
    void Promise.resolve(engine.updateAccount(account.id, { away })).catch(fail)
  }
  // Settings can close while a field still has the focus, and then it never says goodbye.
  const typed = useRef({ text, subject, save })
  typed.current = { text, subject, save }
  useLayoutEffect(
    () => () => {
      const { text: said, subject: about, save: keep } = typed.current
      const { current: was } = latest
      if (about !== was.subject || said !== (was.text || DEFAULT))
        keep({ text: said.trim() ? said : DEFAULT })
    },
    [],
  )
  const over = kept.until > 0 && kept.until <= Date.now()
  const on = kept.on && !over
  const today = midnight(Date.now())
  return (
    <>
      <Head title="Out of office" back={account.id} />
      <div className="panel-part">
        <Line label="Answer for me">
          <Switch
            label="Answer for me"
            on={on}
            onChange={(now) =>
              save({
                on: now,
                ...(now && (over || kept.from < today) ? { from: today } : {}),
                ...(over ? { until: 0 } : {}),
              })
            }
          />
        </Line>
        <Line label="First day">
          <DayPick
            label="First day"
            value={Math.max(kept.from, today)}
            onChange={(from) =>
              save({ from, ...(kept.until && kept.until <= from ? { until: 0 } : {}) })
            }
          />
        </Line>
        <Line label="Last day">
          <DayPick
            label="Last day"
            value={kept.until && !over ? kept.until - 1 : 0}
            none="Until I turn it off"
            onChange={(day) =>
              save({ until: day && after(Math.max(midnight(day), midnight(kept.from))) })
            }
          />
        </Line>
      </div>
      <div
        className="panel-part padded"
        onBlur={() => {
          const said = text.trim() ? text : DEFAULT
          setText(said)
          save({ text: said })
        }}
      >
        <Field label="Subject">
          <input
            value={subject}
            placeholder="Out of office: their subject"
            onChange={(event) => setSubject(event.target.value)}
          />
        </Field>
        <Field label="Answer">
          <textarea rows={6} value={text} onChange={(event) => setText(event.target.value)} />
        </Field>
        <p className="help">
          Everyone who writes to you gets it once, newsletters don’t. It only works while Keni Mail
          is running, so leave this computer on.
        </p>
      </div>
    </>
  )
}

/** Says above the list that answers go out on their own. */
export function AwayLine() {
  const accountId = useApp((s) => s.accountId)
  const accounts = useApp((s) => s.accounts)
  const list = accounts.filter((one) => (!accountId || one.id === accountId) && isAway(one.away))
  const [first] = list
  return (
    <Unfold open={!!first}>
      {first && (
        <div className="trouble-line calm" role="status">
          <Icon name="plane" size={16} />
          <span>
            Out of office is on{accounts.length > 1 && !accountId ? ` for ${first.email}` : ''}
          </span>
          <button
            type="button"
            className="text-button strong"
            onClick={() =>
              void Promise.resolve(
                engine.updateAccount(first.id, { away: { ...first.away, on: false } }),
              ).catch(fail)
            }
          >
            Turn off
          </button>
        </div>
      )}
    </Unfold>
  )
}
