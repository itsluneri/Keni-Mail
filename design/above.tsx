import './above.css'
import { useEffect, useState } from 'react'
import { desk, openSettings } from './desk.ts'
import { Glides } from './glides.tsx'
import { hasLogo, Logo } from './logo.tsx'
import { siteOf, type Mail } from './mails.ts'
import { ownerOf, saveOwner, settings } from './settings.ts'
import { Sign } from './signs.tsx'
import { source } from './source.ts'

/** When an address was last looked after, so switching back and forth doesn’t ask the server each time. */
const looked = new Map<string, number>()

/** What some mailboxes have to say before their mails. */
export function Above({ box, rows, account }: { box: string; rows: Mail[]; account: string }) {
  const { owners } = settings.use()
  const [clean, setClean] = useState(false)
  const away = owners.filter(
    ({ address, away }) => away.on && (account === 'All' || account === address),
  )
  // Somebody has to do something about these, or nothing new comes in.
  const stuck = owners.filter(
    ({ address, state }) =>
      (state === 'auth' || state === 'offline') && (account === 'All' || account === address),
  )
  // Mail that was passed on often ends up in Spam, above all with a new domain, and nobody looks there by themselves.
  const passedOn = account !== 'All' && !ownerOf(account)
  const caught = passedOn && box === 'Inbox' ? source.count(account, 'Spam', rows) : 0
  useEffect(() => {
    if (!passedOn || Date.now() - (looked.get(account) ?? 0) < 60_000) return
    looked.set(account, Date.now())
    source.sync?.(account)
  }, [passedOn, account])
  const full = (box === 'Trash' || box === 'Spam') && rows.length > 0
  const news = box === 'News' ? rows.filter(({ kind }) => kind === 'news') : []
  const who = new Set(news.map((mail) => mail.who)).size
  return (
    <Glides
      className="above"
      of={[
        ...stuck.map(({ address, state }) => address + state),
        ...away.map(({ address }) => address),
        caught,
        full,
        !!who,
        clean,
      ].join()}
    >
      {stuck.map(({ address, state, error }) => (
        <div
          key={`stuck ${address}`}
          className="strip"
          role="status"
          data-red={state === 'auth' || undefined}
        >
          <Sign name={state === 'auth' ? 'lock' : 'web'} size={16} />
          <span>
            {state === 'auth'
              ? `${address} needs you to sign in again`
              : `${address} can’t be reached right now`}
            {state === 'auth' && error && <small> {error}</small>}
          </span>
          <button
            type="button"
            className="tab"
            onClick={() =>
              state === 'auth' ? openSettings('accounts', address) : source.sync?.(address)
            }
          >
            {state === 'auth' ? 'Sign in' : 'Try again'}
          </button>
        </div>
      ))}
      {away.map(({ address, away: it }) => (
        <div key={address} className="strip" role="status">
          <Sign name="plane" size={16} />
          <span>
            Out of office is on{owners.length > 1 && ` for ${address}`}
            {it.until &&
              `, until ${new Date(`${it.until}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`}
          </span>
          <button
            type="button"
            className="tab"
            onClick={() => saveOwner(address, { away: { ...it, on: false } })}
          >
            Turn off
          </button>
        </div>
      ))}
      {caught > 0 && (
        <div key="caught" className="strip" role="status">
          <Sign name="octagon" size={16} />
          <span>
            {many(caught)} to {account} {caught === 1 ? 'is' : 'are'} in Spam
          </span>
          <button type="button" className="tab" onClick={() => desk.go('Spam')}>
            Look
          </button>
        </div>
      )}
      {full && (account === 'All' || ownerOf(account)) && (
        <Empty key={box} box={box} rows={rows} account={account} />
      )}
      {who > 0 && (
        <div key="news" className="strip">
          <Sign name="news" size={16} />
          <span>
            {who === 1 ? 'One sender' : `${who} senders`}
            <span className="strip-more"> {who === 1 ? 'writes' : 'write'} you newsletters</span>
          </span>
          <button
            type="button"
            className="tab"
            aria-expanded={clean}
            onClick={() => setClean(!clean)}
          >
            {clean ? 'Done' : 'Clean up'}
          </button>
        </div>
      )}
      {who > 0 && clean && <Senders key="senders" rows={news} />}
    </Glides>
  )
}

const many = (n: number) => (n === 1 ? 'One mail' : `${n} mails`)

/** Empties Trash or Spam, after a question. */
function Empty({ box, rows, account }: { box: string; rows: Mail[]; account: string }) {
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return
    const over = setTimeout(() => setSure(false), 8000)
    return () => clearTimeout(over)
  }, [sure])
  return (
    <Glides className="strip" of={sure}>
      <Sign name={box === 'Spam' ? 'octagon' : 'trash'} size={16} />
      <span key={String(sure)}>
        {sure ? 'Delete all' : many(source.total?.() ?? rows.length)}
        <span className="strip-more">
          {sure ? ` of ${box}? That can’t be undone.` : ` in ${box}`}
        </span>
      </span>
      {sure && (
        <button key="keep" type="button" className="tab" onClick={() => setSure(false)}>
          Keep it
        </button>
      )}
      <button
        key="empty"
        type="button"
        className="tab"
        data-red={sure || undefined}
        // The second click of a double click is not an answer.
        onClick={(e) => {
          if (!sure) setSure(true)
          else if (e.detail < 2) {
            if (source.empty) source.empty(account, box)
            else desk.drop(rows.map(({ id }) => id))
          }
        }}
      >
        {sure ? 'Delete' : `Empty ${box}`}
      </button>
    </Glides>
  )
}

/** Everybody who sends you newsletters, and the way out next to each. */
function Senders({ rows }: { rows: Mail[] }) {
  const all = new Map<string, Mail[]>()
  for (const mail of rows) all.set(mail.who, [...(all.get(mail.who) ?? []), mail])
  return (
    <section className="senders" aria-label="Who sends you newsletters">
      {Array.from(all, ([who, mails]) => {
        const site = siteOf(mails[0]!)
        const left = mails.some((mail) => mail.left)
        return (
          <div key={who} data-left={left || undefined}>
            {hasLogo(site) ? (
              <Logo site={site} size={28} />
            ) : (
              <span className="sender-face" aria-hidden>
                {who[0]}
              </span>
            )}
            <button type="button" onClick={() => desk.find(who)}>
              <b>{who}</b>
              <small>{many(mails.length)}</small>
            </button>
            {left ? (
              <span>
                <Sign name="check" size={14} />
                Unsubscribed
              </span>
            ) : (
              <button
                type="button"
                className="pill"
                onClick={() =>
                  desk.set(
                    mails.map(({ id }) => id),
                    { left: Date.now() },
                    `Unsubscribed from ${who}`,
                  )
                }
              >
                Unsubscribe
              </button>
            )}
          </div>
        )
      })}
    </section>
  )
}
