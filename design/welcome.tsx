import './welcome.css'
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { flushSync } from 'react-dom'
import { AddSteps } from './add.tsx'
import { Switch, useLinger } from './controls.tsx'
import { ui } from './desk.ts'
import { Chip, Laptop, Layout, Server } from './drawings.tsx'
import icon from './keni.png'
import { keyOf, type Deed } from './keymap.ts'
import { Caps } from './keys.tsx'
import { Logo } from './logo.tsx'
import logos from './logos.json'
import mark from './mark.webp'
import { MOVE, still } from './motion.ts'
import { settings } from './settings.ts'
import { Sign } from './signs.tsx'
import { source } from './source.ts'

/**
 * The first start. It opens with what Keni Mail does. From then on it looks like keni.app, with the same guide lines
 * and the same drawings, so whoever comes from there is still in the same place.
 */

/** A big thing on its way: it takes off softly and lands even softer. */
const GROWS = 'cubic-bezier(0.6, 0, 0.1, 1)'

/** The point first, and the rest of the sentence below it in a quieter color. */
const Heading = ({ lead, children }: { lead: string; children: ReactNode }) => (
  <h1>
    {lead}
    <br />
    <span>{children}</span>
  </h1>
)

/** A line across the window, with a small ring wherever it meets an upright one. */
export const Rule = ({ stops = [0, 1] }: { stops?: number[] }) => (
  <div className="rule" aria-hidden>
    {stops.map((stop) => (
      <i key={stop} style={{ left: `${stop * 100}%` }} />
    ))}
  </div>
)

const MAILS: [who: string, what: string, text: string, time: string, site?: string][] = [
  ['Ida Holm', 'Quick look before lunch?', 'The signup form is three fields now.', '09:41'],
  ['GitHub', 'Build 880 passed', 'All checks have passed.', '09:38', 'github.com'],
  [
    'IKEA',
    'Your order 20418',
    'One desk lamp in moss green leaves our warehouse.',
    '09:30',
    'ikea.com',
  ],
  ['Marek Dvorak', 'Do we still want tabs?', 'Great, I’ll set up the room.', '09:12'],
  ['Figma', 'Small caps', 'When to use them, and when to leave them alone.', '08:55', 'figma.com'],
  [
    'The Sunday Margin',
    'Four essays and a map',
    'A lighthouse that moved twice.',
    '08:47',
    'substack.com',
  ],
  ['DHL', 'Parcel 4101 is on its way', 'It should reach you tomorrow.', '08:31', 'dhl.com'],
  ['Papa', 'Pictures from the garden', 'I finally found the button for this.', '08:30'],
  ['GitHub', 'Build 879 failed', '2 of 210 checks failed.', '08:12', 'github.com'],
  [
    'Cloudflare',
    'Pages that load in a blink',
    'Three small changes for every page.',
    '07:58',
    'cloudflare.com',
  ],
  ['Sofia Reyes', 'Climbing on Tuesday?', 'The new hall has a free evening.', '07:40'],
  [
    'Apple',
    'Your receipt for December',
    'iCloud+ with 200 GB, paid by card.',
    '07:22',
    'apple.com',
  ],
  [
    'Theo Lambert',
    'A label for our honey jars',
    'There’s no hurry, the next honey is in May.',
    '07:05',
  ],
  [
    'IKEA',
    'Everything for the hallway',
    'Hooks, benches and a place for the keys.',
    '06:50',
    'ikea.com',
  ],
  ['Johanna Falk', 'Sunday’s ferry', 'We’re on the 10:15, not the 11:15.', '06:31'],
  [
    'Figma',
    'How nine people draw an ampersand',
    'Nobody agrees on how to draw it.',
    '06:14',
    'figma.com',
  ],
  [
    'GitHub',
    'New sign-in from Windows',
    'If that was you, you’re all good.',
    '06:05',
    'github.com',
  ],
  ['Yuki Mori', 'Tea before I fly?', 'Any afternoon before the 9th is good.', '05:48'],
  ['DHL', 'Parcel 4063 was delivered', 'We left it with your neighbor.', '05:20', 'dhl.com'],
  ['Amara Nwosu', 'Review is at three now', 'Same room, same faces.', '05:02'],
]

/** An inbox as loud as they are. One line after the other goes quiet, until only the words in the middle are left. */
const Quiet = () => (
  <div className="quiet">
    <div>
      {MAILS.map(([who, what, text, time, site], n) => (
        <p key={what} style={{ '--nth': n } as CSSProperties}>
          {site ? <Logo site={site} look={logos[site as keyof typeof logos]} /> : <i />}
          <b>{who}</b>
          <span>
            <b>{what}</b> {text}
          </span>
          <time>{time}</time>
        </p>
      ))}
    </div>
  </div>
)

function Cell(props: { drawing: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="cell">
      <Drawn>{props.drawing}</Drawn>
      <h2>{props.title}</h2>
      <p>{props.children}</p>
    </div>
  )
}
/** A drawing on its faint floor of tiles. */
const Drawn = ({ children }: { children: ReactNode }) => (
  <div className="drawn">
    <span className="floor" />
    {children}
  </div>
)

const Private = () => (
  <>
    <header className="intro">
      <Heading lead="Private by default.">Keni runs on your device.</Heading>
      <p>Your mail is none of our business, so we built Keni to stay out of it.</p>
    </header>
    <Rule stops={[0, 0.5, 1]} />
    <div className="cells" data-two>
      <Cell drawing={<Laptop />} title="Saved on your computer">
        Every message is kept on your own disk, not in a cloud.
      </Cell>
      <Cell drawing={<Server />} title="Nothing on a server">
        We don’t keep a copy, so there’s nothing to read, sell or lose.
      </Cell>
    </div>
  </>
)

/** The two that decide how it looks, and the one that decides whether there is AI at all. */
function Yours() {
  const { layout, ai } = settings.use()
  return (
    <>
      <header className="intro">
        <Heading lead="Make it yours.">You can change it anytime.</Heading>
        <p>Pick where your mailboxes stand, and whether you want AI in here.</p>
      </header>
      <Rule stops={[0, 1 / 3, 2 / 3, 1]} />
      <div className="cells">
        {(['top', 'side'] as const).map((one) => (
          <button
            key={one}
            type="button"
            className="cell"
            aria-pressed={layout === one}
            onClick={() => settings.save({ layout: one })}
          >
            <i className="chosen" />
            <Drawn>
              <Layout side={one === 'side'} />
            </Drawn>
            <h2>{one === 'top' ? 'Mailboxes on top' : 'Mailboxes on the side'}</h2>
            <p>{one === 'top' ? 'More room for your mail.' : 'All of them at a glance.'}</p>
          </button>
        ))}
        <div className="cell" data-off={!ai || undefined}>
          <Switch label="Use AI" on={ai} change={(on) => settings.save({ ai: on })} />
          <Drawn>
            <Chip />
          </Drawn>
          <h2>AI that stays here</h2>
          <p>It runs on this computer. Off means there is none.</p>
        </div>
      </div>
    </>
  )
}

const Account = () => (
  <div className="account">
    <div>
      <Heading lead="Keep the address">you already have.</Heading>
      <p>
        Pick your provider or just type your address. Your own domain works too, and you can add
        more accounts later.
      </p>
    </div>
    <div className="account-form">
      <AddSteps leave={() => {}} />
    </div>
  </div>
)

/** The app the way one has just set it up. With the last click it grows into the real one. */
function Mini() {
  const { layout, owners } = settings.use()
  const boxes = ['Inbox', 'Important', 'News', 'Sent', 'Archive']
  const side = layout === 'side'
  const names = (
    <nav>
      {boxes.map((name, n) => (
        <b key={name} data-on={!n || undefined}>
          {name}
        </b>
      ))}
    </nav>
  )
  return (
    <div className="mini" data-side={side || undefined} aria-hidden>
      <header>
        <b>All</b>
        <span>{owners[0]?.address ?? 'you@example.com'}</span>
      </header>
      {side && names}
      <div>
        {side ? <h3>Inbox</h3> : names}
        {MAILS.slice(0, 12).map(([who, what, text, time, site], n) => (
          <p key={what} data-new={n < 3 || undefined}>
            {site ? <Logo site={site} look={logos[site as keyof typeof logos]} /> : <i />}
            <b>{who}</b>
            <span>
              <b>{what}</b> {text}
            </span>
            <time>{time}</time>
          </p>
        ))}
      </div>
    </div>
  )
}

const HANDY: [Deed, string][] = [
  ['finder', 'Do anything by typing it'],
  ['write', 'Write a mail'],
  ['search', 'Find any mail'],
]

function Ready() {
  const { owners } = settings.use()
  return (
    <div className="ready">
      <div>
        <h1>
          You’re all set.
          <br />
          <span>Enjoy the quiet.</span>
        </h1>
        <p>
          {owners.length
            ? 'Your mail is on its way in. Three keys are all you need to remember:'
            : 'You can add an account anytime, with the plus on top. Three keys are all you need to remember:'}
        </p>
        <ul>
          {HANDY.map(([deed, does]) => (
            <li key={deed}>
              <Caps of={keyOf(deed)} />
              {does}
            </li>
          ))}
        </ul>
      </div>
      <Mini />
    </div>
  )
}

const STEPS = ['Welcome', 'Privacy', 'Make it yours', 'Your account', 'All set']
const [HELLO, ACCOUNT, END] = [0, 3, 4]
/** How long the app takes to come out of its small picture. */
const OPENS = 620

export function Welcome() {
  const { welcome } = ui.use()
  const there = useLinger(welcome || undefined, OPENS)
  return there ? <Steps gone={!welcome} /> : null
}

/** What lies behind everything, and on top the row by which one moves the window. */
export function Ground({ at, stops }: { at: 'quiet' | 'sheet' | 'sky'; stops?: number[] }) {
  return (
    <>
      <div className="ground" aria-hidden>
        <div data-on={at === 'quiet' || undefined}>
          <Quiet />
        </div>
        <div className="clouds" data-on={at === 'sky' || undefined} />
      </div>
      <div className="uprights" aria-hidden />
      <div className="top">
        <img src={mark} alt="Keni" width={18} height={18} draggable={false} />
        <span className="grow" />
        {source.window && (
          <span className="top-window">
            {(
              [
                ['min', 'Minimize'],
                ['max', 'Maximize'],
                ['close', 'Close'],
              ] as const
            ).map(([what, label]) => (
              <button
                key={what}
                type="button"
                className="tab only-icon"
                aria-label={label}
                data-icon={what}
                onClick={() => source.window?.(what)}
              >
                <Sign name={what} />
              </button>
            ))}
          </span>
        )}
      </div>
      <Rule {...(stops && { stops })} />
    </>
  )
}

type Spot = { left: number; top: number; width: number; height: number }
/** A small spot is a circle with that, and on its way the sky has big soft corners. */
const ROUND = 140
const EVERYWHERE = 'inset(0px 0px 0px 0px round 0px)'
/** Only this spot of the sky can be seen. */
const only = (box: HTMLElement, { left, top, width, height }: Spot, round: number) =>
  `inset(${top}px ${box.clientWidth - left - width}px ${box.clientHeight - top - height}px ${left}px round ${round}px)`

function Steps({ gone }: { gone: boolean }) {
  const [n, setN] = useState(HELLO)
  const { owners } = settings.use()
  const [had] = useState(owners.length)
  const page = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const sky = useRef<HTMLDivElement>(null)
  const start = useRef<HTMLButtonElement>(null)
  const was = useRef(n)
  /** Whoever comes back to the first one doesn't have to wait for it again. */
  const [seen, setSeen] = useState(false)
  const [floods, setFloods] = useState(false)
  /** The lines and the drawings of the second one come one after the other, but only out of the sky. */
  const [draws, setDraws] = useState(false)
  const busy = useRef(false)
  /** The sky on its way back. Whoever is in a hurry doesn’t have to wait for that. */
  const back = useRef<Animation>(undefined)
  const turn = useRef(0)

  /** Where the blue dot stands on the line for a step. */
  const dot = (step: number): Spot => {
    const it = box.current!
    const edge = Number.parseFloat(getComputedStyle(it.querySelector('.uprights')!).left)
    const foot = Number.parseFloat(getComputedStyle(it).getPropertyValue('--foot-tall'))
    const left = edge + ((it.clientWidth - 2 * edge) * step) / END
    return { left: left - 5, top: it.clientHeight - foot - 5, width: 9, height: 9 }
  }

  /** The sky comes out of one spot until there is nothing else, and goes back into another one. */
  const flood = async (next: number) => {
    const it = sky.current!
    const mine = ++turn.current
    const from =
      n === END ? undefined : n === HELLO ? start.current!.getBoundingClientRect() : dot(n)
    busy.current = true
    flushSync(() => setFloods(true))
    const mark = it.querySelector('img')!
    if (from) {
      if (n === HELLO)
        mark.animate(
          { opacity: [0, 1], scale: [0.7, 1] },
          { duration: 300, delay: 220, easing: GROWS, fill: 'both' },
        )
      await it.animate(
        { clipPath: [only(it, from, ROUND), EVERYWHERE] },
        { duration: n === HELLO ? 520 : 460, easing: GROWS, fill: 'forwards' },
      ).finished
    }
    flushSync(() => {
      setDraws(n === HELLO)
      setSeen(true)
      setN(next)
    })
    if (next !== END) {
      if (n === HELLO) {
        await new Promise((done) => setTimeout(done, 90))
        mark.animate({ opacity: [1, 0], scale: [1, 0.5] }, { duration: 260, fill: 'forwards' })
      }
      busy.current = false
      back.current = it.animate(
        { clipPath: [EVERYWHERE, only(it, dot(next), ROUND)] },
        { duration: 640, easing: GROWS, fill: 'forwards' },
      )
      await back.current.finished
      if (mine !== turn.current) return
    }
    // The sky has to be hidden before it lets go of its last small spot, or it is everywhere for one moment.
    flushSync(() => setFloods(false))
    for (const one of [it, mark]) for (const run of one.getAnimations()) run.cancel()
    busy.current = false
    if (n === HELLO) setTimeout(() => setDraws(false), 1200)
  }

  const to = (next: number) => {
    if (busy.current || next < HELLO || next === n) return
    back.current?.finish()
    back.current = undefined
    if (next > END) {
      localStorage.setItem('keni welcomed', '1')
      if (!still()) opens(box.current!)
      return ui.save({ welcome: false })
    }
    if (!still() && (n === HELLO || n === END || next === END) && next !== HELLO)
      return void flood(next)
    setSeen(true)
    setN(next)
  }
  const go = (by: 1 | -1) => to(n + by)
  // The next one comes from the side one goes to.
  useLayoutEffect(() => {
    const way = Math.sign(n - was.current)
    was.current = n
    if (!way || floods || still()) return
    page.current!.animate({ translate: [`${way * 24}px 0`, '0 0'], opacity: [0, 1] }, MOVE)
  }, [n])
  useEffect(() => box.current!.focus(), [])
  // Somebody has signed in, so it goes on by itself.
  useEffect(() => {
    if (n === ACCOUNT && owners.length > had) go(1)
  }, [owners.length])

  const at = n === HELLO ? 'quiet' : n === END ? 'sky' : 'sheet'
  return (
    <div
      ref={box}
      className="welcome"
      tabIndex={-1}
      inert={gone}
      data-gone={gone || undefined}
      data-at={at}
      data-seen={seen || undefined}
      data-floods={floods || undefined}
      data-draws={draws || undefined}
      role="dialog"
      aria-modal
      aria-label="Welcome to Keni Mail"
      onKeyDown={(e) => {
        e.stopPropagation()
        if ((e.target as Element).closest('input, button')) return
        if ((e.key === 'Enter' || e.key === 'ArrowRight') && n !== ACCOUNT) go(1)
        else if (e.key === 'ArrowLeft') go(-1)
        else return
        e.preventDefault()
      }}
    >
      <Ground at={at} {...(n === ACCOUNT && { stops: [0, 0.5, 1] })} />
      {n === HELLO && !seen && (
        <div className="page-in ahead" aria-hidden inert>
          <Private />
        </div>
      )}
      <div key={n} ref={page} className="page-in" data-step={n}>
        {n === HELLO ? (
          <div className="hello">
            <AppIcon />
            <Heading lead="Welcome to Keni Mail.">Let’s quiet your inbox.</Heading>
            <button ref={start} type="button" className="go" onClick={() => go(1)}>
              Get started
            </button>
          </div>
        ) : n === 1 ? (
          <Private />
        ) : n === 2 ? (
          <Yours />
        ) : n === ACCOUNT ? (
          <Account />
        ) : (
          <Ready />
        )}
      </div>
      {n !== HELLO && (
        <footer className="foot" style={{ '--at': n / END } as CSSProperties}>
          <Rule
            stops={n === 1 || n === ACCOUNT ? [0, 0.5, 1] : n === 2 ? [0, 1 / 3, 2 / 3, 1] : [0, 1]}
          />
          <u role="img" aria-label={`Step ${n} of ${END}: ${STEPS[n]}`} />
          <button type="button" className="back" onClick={() => go(-1)}>
            Back
          </button>
          {[1, 2, 3].map((step) => (
            <button
              key={step}
              type="button"
              className="foot-step"
              style={{ '--nth': step / END } as CSSProperties}
              aria-current={step === n || undefined}
              data-past={step < n || undefined}
              onClick={() => to(step)}
            >
              {STEPS[step]}
            </button>
          ))}
          <button
            type="button"
            className="go"
            data-quiet={n === ACCOUNT || undefined}
            onClick={() => go(1)}
          >
            {n === END
              ? 'Open Keni Mail'
              : n === ACCOUNT
                ? owners.length
                  ? 'Skip'
                  : 'Do this later'
                : 'Continue'}
          </button>
        </footer>
      )}
      <div ref={sky} className="flood clouds" aria-hidden>
        <img src={mark} alt="" draggable={false} />
      </div>
    </div>
  )
}

/** The small picture of the app grows until it is the window, and right there is the real one. */
function opens(box: HTMLElement) {
  const mini = box.querySelector<HTMLElement>('.mini')
  const how = { duration: OPENS, easing: GROWS, fill: 'forwards' } as const
  for (const one of box.querySelectorAll('.ready > div:first-child, .foot, .top'))
    one.animate({ opacity: [1, 0] }, { duration: 160, fill: 'forwards' })
  box.animate({ opacity: [1, 0] }, { ...how, delay: OPENS * 0.5, duration: OPENS * 0.5 })
  if (!mini) return
  const { left, top, width, height } = mini.getBoundingClientRect()
  const scale = Math.max(innerWidth / width, innerHeight / height)
  mini.animate(
    {
      translate: ['0 0', `${-left}px ${-top}px`],
      scale: [1, scale],
      borderRadius: ['18px', '0px'],
    },
    how,
  )
}

/** For whoever needs the icon of the app on this ground. */
export const AppIcon = () => <img src={icon} alt="" width={72} height={72} draggable={false} />
