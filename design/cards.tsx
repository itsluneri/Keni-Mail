import './cards.css'
import { useEffect, useState } from 'react'
import { desk } from './desk.ts'
import { Glides } from './glides.tsx'
import { hasLogo, Logo } from './logo.tsx'
import { siteOf, type Mail } from './mails.ts'
import { settings } from './settings.ts'
import { Sign } from './signs.tsx'
import { store } from './store.ts'

const news = store<{ all: { id: number; mail: Mail }[] }>({ all: [] })
let ids = 0
const drop = (id: number) => news.save({ all: news.get().all.filter((one) => one.id !== id) })

/** Shows a new mail in the corner for a moment. Never more than three. */
export const tell = (mail: Mail) =>
  news.save({ all: [...news.get().all, { id: ++ids, mail }].slice(-3) })

/** Whether somebody wants to hear about it. */
export const tells = ({ kind }: Mail) => {
  const { notify } = settings.get()
  return notify === 'all' ? kind !== 'news' : notify === 'important' && kind === 'important'
}

export function Cards() {
  const { all } = news.use()
  return (
    <Glides className="cards" role="status" of={all} floats="rise">
      {all.map(({ id, mail }) => (
        <Card key={id} mail={mail} gone={() => drop(id)} />
      ))}
    </Glides>
  )
}

function Card({ mail, gone }: { mail: Mail; gone: () => void }) {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const over = setTimeout(gone, 7000)
    return () => clearTimeout(over)
  }, [held])
  const site = siteOf(mail)
  const here = !!mail.thread || desk.all().some(({ id }) => id === mail.id)
  return (
    <div
      className="note"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
    >
      <button
        type="button"
        onClick={() => {
          gone()
          if (here) desk.open(mail.id)
        }}
      >
        {hasLogo(site) ? (
          <Logo site={site} size={32} />
        ) : (
          <span className="note-face" aria-hidden>
            {mail.who[0]}
          </span>
        )}
        <span>
          <b>{mail.who}</b>
          <span>{mail.subject}</span>
          <small>{mail.text}</small>
        </span>
      </button>
      <span className="note-do">
        {here && (
          <button
            type="button"
            className="tab only-icon"
            aria-label="Archive"
            onClick={() => {
              gone()
              desk.set([mail.id], { place: 'archive' }, 'archived')
            }}
          >
            <Sign name="archive" size={16} />
          </button>
        )}
        <button type="button" className="tab only-icon" aria-label="Close" onClick={gone}>
          <Sign name="close" size={14} />
        </button>
      </span>
    </div>
  )
}
