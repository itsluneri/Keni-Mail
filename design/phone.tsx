import './phone.css'
import { Component, createRef, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { qr } from '../src/shared/qr.ts'
import { Line } from './controls.tsx'
import { ui } from './desk.ts'
import { calm, come, GROW, leave as goes } from './cascade.ts'
import { Glides } from './glides.tsx'
import { still } from './motion.ts'
import icon from './keni.png'
import app from './phone-app.webp'
import frame from './phone-frame.webp'
import { settings } from './settings.ts'
import { Sign, type SignName } from './signs.tsx'
import { phone, source } from './source.ts'

/** There is no phone app yet. As soon as there is one, its two addresses go in here and the buttons work. */
const STORES: [name: string, small: string, icon: SignName, link: string][] = [
  ['App Store', 'Download on the', 'apple', ''],
  ['Google Play', 'Get it on', 'play', ''],
]

/** How many points wide a dot is. A phone reads it best when that is a whole number. */
const DOT = 4

/** A code one can scan. It is dark on white in the dark too, because many cameras can't read it the other way around. */
function Code({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const dots = qr(text, undefined, 8)
    const size = dots.length
    const corner = (x: number, y: number) =>
      (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8)
    // What lies below the sign in the middle is left out. The code still says everything without that.
    const middle = (x: number, y: number) =>
      Math.max(Math.abs(x - (size - 1) / 2), Math.abs(y - (size - 1) / 2)) < 4.5
    const path = dots.flatMap((line, y) =>
      line.flatMap((on, x) =>
        on && !corner(x, y) && !middle(x, y) ? [`M${x + 0.5} ${y + 0.5}h.01`] : [],
      ),
    )
    return { size, path: path.join('') }
  }, [text])
  return (
    <span className="code">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        width={size * DOT}
        height={size * DOT}
        role="img"
        aria-label="A code to scan with your phone"
      >
        <path className="code-dots" d={path} />
        {[
          [0, 0],
          [size - 7, 0],
          [0, size - 7],
        ].map(([x, y]) => (
          <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
            <rect className="code-ring" x={0.5} y={0.5} width={6} height={6} rx={1.6} />
            <rect x={2} y={2} width={3} height={3} rx={0.8} />
          </g>
        ))}
      </svg>
      <img src={icon} alt="" width={34} height={34} draggable={false} />
    </span>
  )
}

/** The four parts of the sign of Google Play, each in its own color. */
const PLAY = [
  [
    'M3.1 2.76L12.41 12.02L3.11 21.26C3.05 21.11 3 20.94 3 20.76L3.01 3.24C3 3.08 3.04 2.91 3.1 2.76Z',
    '#00a0ff',
  ],
  ['M13.27 11.16L4.07 2.01C4.35 1.97 4.62 2.02 4.86 2.16L15.99 8.46Z', '#00e676'],
  ['M13.27 12.88L15.96 15.56L4.86 21.84C4.62 21.98 4.35 22.02 4.1 21.99Z', '#ff3a44'],
  [
    'M20.34 13.08L17.07 14.93L14.14 12.02L17.1 9.08L20.34 10.92C20.73 11.14 20.97 11.55 20.97 12C20.97 12.45 20.73 12.86 20.34 13.08Z',
    '#ffd500',
  ],
] as const
const Play = () => (
  <svg viewBox="0 0 24 24" width={24} height={24} aria-hidden>
    {PLAY.map(([d, fill]) => (
      <path key={fill} d={d} fill={fill} />
    ))}
  </svg>
)

function Stores() {
  return (
    <div className="stores">
      {STORES.map(([name, small, sign, link]) => {
        const inside = (
          <>
            {sign === 'play' ? <Play /> : <Sign name={sign} size={24} />}
            <span>
              <small>{link ? small : 'Coming to'}</small>
              <b>{name}</b>
            </span>
          </>
        )
        return link ? (
          <button key={name} type="button" className="store" onClick={() => source.open(link)}>
            {inside}
          </button>
        ) : (
          <span key={name} className="store">
            {inside}
          </span>
        )
      })}
    </div>
  )
}

/** On the design page there is no engine, so the code leads nowhere. */
const pretend = async () => ({
  link: `keni-mail://sync?v=1&p=50123&k=${'aB3_xYz'.repeat(6)}a&h=192.168.1.20`,
  until: Date.now() + 300_000,
})

/** One step makes room for the next, piece by piece, like one window does for another (cascade.ts). */
class Turns extends Component<{ of: string; children: ReactNode }> {
  box = createRef<HTMLDivElement>()
  override getSnapshotBeforeUpdate(was: { of: string }) {
    if (was.of === this.props.of || still()) return null
    return this.box.current!.querySelector(':scope > :not([data-goes])')!.cloneNode(true)
  }
  override componentDidUpdate(_: unknown, __: unknown, copy: HTMLElement | null) {
    if (!copy) return
    const box = this.box.current!
    for (const old of box.querySelectorAll(':scope > [data-goes]')) old.remove()
    const now = box.firstElementChild as HTMLElement
    copy.dataset.goes = ''
    copy.inert = true
    // Its ring would start from the beginning.
    copy.querySelector('.lasts circle + circle')?.remove()
    box.append(copy)
    calm(copy)
    calm(now)
    const last = goes(copy, 1)
    if (last) last.onfinish = () => copy.remove()
    else copy.remove()
    come(now, 1)
  }
  override render() {
    return (
      <div ref={this.box} className="sync-turns">
        {this.props.children}
      </div>
    )
  }
}

/** One scans the code, says yes here, and the phone has everything it needs. */
function Sync({ leave }: { leave: () => void }) {
  const { state, device } = phone.use()
  const { owners } = settings.use()
  const [code, setCode] = useState<{ link: string; until: number; lasts: number }>()
  const [wrong, setWrong] = useState('')
  const [left, setLeft] = useState(0)
  const open = useRef(true)
  const show = async () => {
    setCode(undefined)
    setWrong('')
    phone.save({ state: '', device: '' })
    try {
      const next = await (source.phone?.code ?? pretend)()
      if (!open.current) return source.phone?.close()
      const lasts = next.until - Date.now()
      setLeft(Math.round(lasts / 1000))
      setCode({ ...next, lasts })
    } catch (error) {
      if (open.current) setWrong(error instanceof Error ? error.message : 'Something went wrong.')
    }
  }
  useEffect(() => {
    open.current = true
    void show()
    return () => {
      open.current = false
      source.phone?.close()
    }
  }, [])
  useEffect(() => {
    if (!code) return
    const every = setInterval(
      () => setLeft(Math.max(0, Math.round((code.until - Date.now()) / 1000))),
      500,
    )
    return () => clearInterval(every)
  }, [code])
  const own = owners.filter((one) => one.provider === 'cloudflare')
  const count = owners.length - own.length
  const over = state === 'over' || (!!code && !left)
  const at =
    state === 'asks' || state === 'synced' ? state : wrong ? 'wrong' : over ? 'over' : 'code'
  return (
    <Glides className="sync" of={[at, !!code].join()} swaps pace={GROW}>
      <Turns of={at}>
        {at === 'asks' ? (
          <div key="asks" className="sync-in">
            <span className="sync-sign">
              <Sign name="phone" size={28} />
            </span>
            <h3>{device} wants to connect</h3>
            <p>
              It gets your {count === 1 ? 'account' : `${count} accounts`} with{' '}
              {count === 1 ? 'its sign-in' : 'their sign-ins'}, and your settings. Only allow it if
              this is your phone.
            </p>
            <div className="deeds">
              <button
                type="button"
                className="pill"
                data-main
                // The second click of a double click is not an answer.
                onClick={(e) => e.detail < 2 && source.phone?.answer(true)}
              >
                Allow
              </button>
              <button
                type="button"
                className="tab"
                onClick={() => {
                  source.phone?.answer(false)
                  leave()
                }}
              >
                Don’t allow
              </button>
            </div>
          </div>
        ) : at === 'synced' ? (
          <div key="synced" className="sync-in">
            <span className="sync-sign">
              <Sign name="check" size={28} />
            </span>
            <h3>{device} is synced</h3>
            <p>
              It gets its mail by itself from now on, also when this computer is off.
              {own.length > 0 && ` ${own[0]!.address} stays on this computer for now.`}
            </p>
            <div className="deeds">
              <button type="button" className="pill" data-main onClick={leave}>
                Done
              </button>
            </div>
          </div>
        ) : at === 'wrong' || at === 'over' ? (
          <div key={at} className="sync-in">
            <span className="sync-sign">
              <Sign name="qr" size={28} />
            </span>
            <h3>
              {at === 'wrong' ? 'There is no code right now' : 'This code doesn’t work anymore'}
            </h3>
            <p>{wrong || 'A code only works for a few minutes, and for one phone.'}</p>
            <div className="deeds">
              <button type="button" className="pill" data-main onClick={() => void show()}>
                {at === 'wrong' ? 'Try again' : 'Show a new one'}
              </button>
            </div>
          </div>
        ) : (
          <div key="code" className="sync-in">
            {code ? <Code text={code.link} /> : <span className="code" data-empty />}
            <p>
              Open Keni Mail on your phone and scan this. Your phone has to be in the wifi of the
              same router.
            </p>
            <small className="lasts">
              <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden>
                <circle cx={8} cy={8} r={6.5} />
                {code && (
                  <circle
                    key={code.link}
                    cx={8}
                    cy={8}
                    r={6.5}
                    pathLength={1}
                    style={{ animationDuration: `${code.lasts}ms` }}
                  />
                )}
              </svg>
              {code
                ? `Works for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
                : 'Making a code'}
            </small>
          </div>
        )}
      </Turns>
    </Glides>
  )
}

/** The code in a window of its own. The settings turn into it, and back again. */
export function SyncPane({ leave }: { leave: () => void }) {
  return (
    <>
      <div className="paper">
        <header className="dialog-head">
          <h2>Sync with your phone</h2>
          <button type="button" className="tab only-icon" aria-label="Close" onClick={leave}>
            <Sign name="close" size={16} />
          </button>
        </header>
        <Sync leave={leave} />
      </div>
      <footer className="dialog-base add-base">
        <small>
          <Sign name="lock" size={14} />
          Encrypted, and only inside your own network
        </small>
      </footer>
    </>
  )
}

/** The page about the phone in the settings. The phone and what is on it are the ones from keni.app. */
export function PhonePage() {
  return (
    <>
      <div className="phone-top">
        <div>
          <h3>Keni Mail on your phone</h3>
          <p>The same mail and the same quiet, wherever you are. The phone app comes later.</p>
          <Stores />
        </div>
        <span className="phone-real" aria-hidden>
          <img src={app} alt="" draggable={false} />
          <b>9:41</b>
          <img src={frame} alt="" draggable={false} />
        </span>
      </div>
      <Line
        label="Sync with your phone"
        note="Scan a code, and your accounts and settings come along"
      >
        <button
          type="button"
          className="pill"
          data-main
          onClick={() => ui.save({ panel: { name: 'sync' } })}
        >
          <Sign name="qr" size={16} />
          Show the code
        </button>
      </Line>
    </>
  )
}
