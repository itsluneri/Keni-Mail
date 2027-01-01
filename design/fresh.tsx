import './fresh.css'
import { useEffect, useState } from 'react'
import { Glides } from './glides.tsx'
import type { Content } from './menu.tsx'
import { MOVE } from './motion.ts'
import { settings } from './settings.ts'
import { source } from './source.ts'

/** One update, as it stands at keni.app/changelog. */
type Update = { day: string; title: string; text: string; points: string[] }

const PAGE = 'https://keni.app/changelog'
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

const plain = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, ' ').trim() ?? ''

/** Reads the page the way a person does: a day, a headline, a sentence and maybe a list. Its pictures are left out. */
function read(html: string): Update[] {
  const page = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(page.querySelectorAll('article[id]'), (one) => {
    one.querySelectorAll('[aria-hidden="true"]').forEach((it) => it.remove())
    const title = one.querySelector('h2')
    return {
      day: one.querySelector('time')?.dateTime ?? one.id,
      title: plain(title),
      text: plain(one.querySelector('h2 ~ p')),
      points: Array.from(one.querySelectorAll('li'), plain).filter(Boolean),
    }
  }).filter(({ title }) => title)
}

let asked: Promise<Update[]> | undefined
/** What has come back, so the next time it is there at once. */
let known: Update[] | undefined
export function updates() {
  asked ??= source
    .changelog()
    .then((html) => (known = read(html)))
    .catch((error: unknown) => {
      // The next one who asks tries again.
      asked = undefined
      throw error
    })
  return asked
}

/** Whether there is an update one hasn't read about yet. */
export function useFresh() {
  const { news } = settings.use()
  const [last, setLast] = useState('')
  useEffect(() => {
    let live = true
    void updates().then(
      ([first]) => live && setLast(first?.day ?? ''),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])
  return !!last && last !== news
}

function Fresh() {
  const [all, setAll] = useState(known)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    const start = performance.now()
    // The card first gets here, and only then what stands in it changes.
    const then = (run: () => void) =>
      setTimeout(run, Math.max(0, MOVE.duration + 50 - (performance.now() - start)))
    updates().then(
      (found) => {
        if (found[0]) settings.save({ news: found[0].day })
        if (!all) then(() => setAll(found))
      },
      () => then(() => setFailed(true)),
    )
  }
  useEffect(load, [])
  return (
    <Glides className="fresh" of={failed ? 'failed' : !!all} swaps>
      {failed ? (
        <article key="failed">
          <p>The changelog can’t be reached right now.</p>
          <button type="button" className="pill" onClick={load}>
            Try again
          </button>
        </article>
      ) : all ? (
        all.map(({ day, title, text, points }) => (
          <article key={day}>
            <time dateTime={day}>{date.format(new Date(`${day}T12:00`))}</time>
            <h3>{title}</h3>
            <p>{text}</p>
            {points.length > 0 && (
              <ul>
                {points.map((one) => (
                  <li key={one}>{one}</li>
                ))}
              </ul>
            )}
          </article>
        ))
      ) : (
        <article
          key="waits"
          className="fresh-waits"
          role="status"
          aria-label="Getting the changelog"
        >
          <i />
          <i />
          <i />
        </article>
      )}
    </Glides>
  )
}

/** Comes instead of the menu it is opened from, and goes back to it. */
export const freshMenu = (back: () => void): Content => ({
  title: 'What’s new',
  back,
  wide: 380,
  body: () => <Fresh />,
  sheet: [],
  base: [
    {
      label: 'Open keni.app/changelog',
      icon: 'web',
      run: () => source.open(PAGE),
    },
  ],
})
