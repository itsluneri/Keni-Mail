import './fresh.css'
import { useEffect, useState, type CSSProperties } from 'react'
import apps from '../website/src/assets/docs/apps.webp'
import finder from '../website/src/assets/docs/finder.webp'
import inbox from '../website/src/assets/docs/inbox.webp'
import needs from '../website/src/assets/docs/needs.webp'
import sideways from '../website/src/assets/docs/side.webp'
import { PaperBlur } from './controls.tsx'
import { desk, openSettings, ui } from './desk.ts'
import { settings } from './settings.ts'
import { Sign } from './signs.tsx'
import { NEEDS } from './sorting.ts'
import { source } from './source.ts'
import { merged, OURS, type Update } from './updates.ts'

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
  }).filter(({ day, title }) => title && /^\d{4}-\d\d-\d\d$/.test(day))
}

let asked: Promise<Update[]> | undefined
/** What came with the app, and whatever the website has told since. So there is always something to read. */
let known = OURS
function updates() {
  asked ??= source
    .changelog()
    .then((html) => (known = merged(OURS, read(html))))
    .catch(() => {
      // Without internet there is still what came with the app. The next one who asks tries again.
      asked = undefined
      return known
    })
  return asked
}

function useUpdates() {
  const [all, setAll] = useState(known)
  useEffect(() => {
    let live = true
    void updates().then((found) => live && setAll(found))
    return () => {
      live = false
    }
  }, [])
  return all
}

/** Whether there is an update one hasn't read about yet. */
export function useFresh() {
  const { news } = settings.use()
  const [first] = useUpdates()
  return !!first && first.day > news
}

/** A part of a picture: how wide it is next to its card, and which part of it one sees. */
const part = (src: string, wide: number, at: string): CSSProperties => ({
  backgroundImage: `url("${src}")`,
  backgroundSize: `${wide}%`,
  backgroundPosition: at,
})

/** What one can try right from here. */
function Tries({ leave }: { leave: () => void }) {
  const { ai, layout } = settings.use()
  const side = layout === 'side'
  const all = [
    {
      title: 'See who waits for you',
      text: 'Needs you collects every mail that still wants an answer.',
      does: 'Open Needs you',
      look: part(needs, 155, '0 0'),
      run: () => {
        leave()
        desk.go(NEEDS)
      },
    },
    {
      title: 'Do anything by typing it',
      text: 'Write, search, switch accounts or change a setting.',
      does: 'Try it',
      look: part(finder, 150, '50% 24%'),
      run: () => ui.save({ panel: undefined, finder: true }),
    },
    {
      title: 'Put your mailboxes on the side',
      text: 'See all of them at a glance, or keep them on top.',
      does: side ? 'Move them to the top' : 'Move them to the side',
      look: part(sideways, 155, '0 0'),
      run: () => {
        leave()
        settings.save({ layout: side ? 'top' : 'side' })
      },
    },
    ...(ai
      ? [
          {
            title: 'Use your mail in Claude',
            text: 'Connect an AI app. It asks you before it sees your mail.',
            does: 'Connect an app',
            look: part(apps, 125, '50% 84%'),
            run: () => openSettings('ai'),
          },
        ]
      : []),
  ]
  return (
    <div className="tries">
      {all.map(({ title, text, does, look, run }) => (
        <button key={title} type="button" onClick={run}>
          <i style={look} />
          <b>{title}</b>
          <span>{text}</span>
          <em>{does}</em>
        </button>
      ))}
    </div>
  )
}

const Points = ({ of }: { of: string[] }) =>
  of.length > 0 && (
    <ul>
      {of.map((one) => (
        <li key={one}>{one}</li>
      ))}
    </ul>
  )

const Day = ({ of }: { of: string }) => (
  <time dateTime={of}>{date.format(new Date(`${of}T12:00`))}</time>
)

/** Everything that's new, the latest update big on top and the ones before it below. */
export function Fresh({ leave }: { leave: () => void }) {
  const [first, ...before] = useUpdates()
  const day = first?.day
  useEffect(() => {
    if (day && day > settings.get().news) settings.save({ news: day })
  }, [day])
  if (!first) return null
  const launch = OURS.at(-1)!.day
  const tries = (one: Update) => one.day === launch && <Tries leave={leave} />
  return (
    <>
      <div className="paper-box">
        <div className="paper-cut">
          <div className="paper fresh">
            <article>
              <header>
                <Day of={first.day} />
                <h2>{first.title}</h2>
                <p>{first.text}</p>
                <img src={inbox} alt="" width={1920} height={1240} draggable={false} />
              </header>
              <div className="fresh-sheet">
                <Points of={first.points} />
                {tries(first)}
              </div>
            </article>
            {before.map((one) => (
              <article key={one.day} className="fresh-before">
                <Day of={one.day} />
                <h3>{one.title}</h3>
                <p>{one.text}</p>
                <Points of={one.points} />
                {tries(one)}
              </article>
            ))}
          </div>
          <PaperBlur top />
          <PaperBlur />
        </div>
        <button type="button" className="fresh-close" aria-label="Close" onClick={leave}>
          <Sign name="close" />
        </button>
      </div>
      <div className="dialog-base">
        <button type="button" className="tab" onClick={() => source.open(PAGE)}>
          <Sign name="web" size={16} />
          Open keni.app/changelog
        </button>
      </div>
    </>
  )
}
