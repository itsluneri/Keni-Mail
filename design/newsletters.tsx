import './newsletters.css'
import { useEffect, useState } from 'react'
import { desk } from './desk.ts'
import { Dots } from './dots.tsx'
import { Logo, hasLogo, logos } from './logo.tsx'
import { Sign } from './signs.tsx'
import { source, type Newsletter } from './source.ts'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const year = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' })
const when = (at: number) =>
  new Date(at).getFullYear() === new Date().getFullYear() || Date.now() - at < 90 * 86_400_000
    ? day.format(at)
    : year.format(at)

const mails = (n: number) => `${n} ${n === 1 ? 'mail' : 'mails'}`
const often = ({ recent, total }: Newsletter) =>
  recent ? `${mails(recent)} in 3 months` : `${mails(total)}, none lately`

const keyOf = (one: Newsletter) => `${one.account} ${one.address}`

/** Everybody who sends newsletters, in all mailboxes, and the way out next to each. */
export function Newsletters({ account }: { account: string }) {
  const [list, setList] = useState<Newsletter[]>()
  const [busy, setBusy] = useState<string[]>([])
  // Their logos may come in a little later.
  logos.use()
  const load = () => source.newsletters(account).then(setList, () => setList((had) => had ?? []))
  useEffect(() => void load(), [account])
  if (!list) return null
  if (!list.length)
    return (
      <div className="list-empty">
        <Dots icon="mail-letter" />
        <p>Nobody sends you newsletters</p>
      </div>
    )
  const leave = async (one: Newsletter) => {
    setBusy((some) => [...some, keyOf(one)])
    await source.leave(one)
    await load()
    setBusy((some) => some.filter((key) => key !== keyOf(one)))
  }
  const part = (name: string, some: Newsletter[]) =>
    some.length > 0 && (
      <section key={name} className="letters" aria-label={name}>
        <h2 className="day">
          {name} <small>{some.length}</small>
        </h2>
        {some.map((one) => (
          <div key={keyOf(one)} className="letter-line" data-left={one.left || undefined}>
            <button
              type="button"
              className="letter-who"
              aria-label={`Show mail from ${one.who}`}
              onClick={() => desk.find(one.who)}
            >
              {hasLogo(one.site) ? (
                <Logo site={one.site} size={28} />
              ) : (
                <span className="letter-face" aria-hidden>
                  {one.who[0]?.toUpperCase()}
                </span>
              )}
              <span>
                <b>{one.who}</b>
                <small>{one.address}</small>
              </span>
            </button>
            <span className="letter-often">{often(one)}</span>
            <time dateTime={new Date(one.last).toISOString()}>{when(one.last)}</time>
            {one.left ? (
              <span className="letter-gone">
                <Sign name="check" size={14} />
                Unsubscribed
              </span>
            ) : (
              <button
                type="button"
                className="pill"
                disabled={busy.includes(keyOf(one))}
                aria-label={`Unsubscribe from ${one.who}`}
                onClick={() => void leave(one)}
              >
                Unsubscribe
              </button>
            )}
          </div>
        ))}
      </section>
    )
  return (
    <>
      {part(
        'You get these',
        list.filter(({ left }) => !left),
      )}
      {part(
        'Unsubscribed',
        list.filter(({ left }) => left),
      )}
    </>
  )
}
