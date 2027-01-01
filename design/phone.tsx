import './phone.css'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Line } from './controls.tsx'
import { ui } from './desk.ts'
import icon from './keni.png'
import app from './phone-app.webp'
import frame from './phone-frame.webp'
import { Sign, type SignName } from './signs.tsx'
import { source } from './source.ts'

/** There is no phone app yet. As soon as there is one, its two addresses go in here and the buttons work. */
const STORES: [name: string, small: string, icon: SignName, link: string][] = [
  ['App Store', 'Download on the', 'apple', ''],
  ['Google Play', 'Get it on', 'play', ''],
]

const SIDE = 29

/** Looks like a code one can scan, but nothing is in it: the phone app has to be there first. */
function picture(seed: number) {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const dots: string[] = []
  const corner = (x: number, y: number) =>
    (x < 8 && y < 8) || (x >= SIDE - 8 && y < 8) || (x < 8 && y >= SIDE - 8)
  const middle = (x: number, y: number) => Math.abs(x - 14) < 4 && Math.abs(y - 14) < 4
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++)
      if (next() > 0.52 && !corner(x, y) && !middle(x, y)) dots.push(`M${x + 0.5} ${y + 0.5}h.01`)
  return dots.join('')
}

function Code({ size = 180, seed }: { size?: number; seed: number }) {
  const dots = useMemo(() => picture(seed), [seed])
  return (
    <span className="code" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${SIDE} ${SIDE}`} role="img" aria-label="A code to scan">
        <path key={seed} className="code-dots" d={dots} />
        {[
          [0, 0],
          [SIDE - 7, 0],
          [0, SIDE - 7],
        ].map(([x, y]) => (
          <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
            <rect className="code-ring" x={0.5} y={0.5} width={6} height={6} rx={2} />
            <rect x={2} y={2} width={3} height={3} rx={1} />
          </g>
        ))}
      </svg>
      <img src={icon} alt="" width={size * 0.2} height={size * 0.2} draggable={false} />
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

/** How long one code can be used, in seconds. */
const LASTS = 30

const fresh = () => ({
  code: String(100_000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900_000)),
  until: Date.now() + LASTS * 1000,
})

/** One scans the picture or types the number. Both only work for a moment, then there are new ones. */
function Sync() {
  const [{ code, until }, setNow] = useState(fresh)
  const [left, setLeft] = useState(LASTS)
  useEffect(() => {
    const look = () => {
      const more = Math.ceil((until - Date.now()) / 1000)
      if (more > 0) setLeft(more)
      else {
        setNow(fresh())
        setLeft(LASTS)
      }
    }
    const every = setInterval(look, 250)
    return () => clearInterval(every)
  }, [until])
  return (
    <div className="sync">
      <Code seed={Number(code)} />
      <p>Open Keni Mail on your phone and scan this, or type the code.</p>
      <div className="digits" role="img" aria-label={`The code is ${code}`}>
        {Array.from(code, (one, nth) => (
          <b key={`${code} ${nth}`} style={{ '--nth': nth } as CSSProperties}>
            {one}
          </b>
        ))}
      </div>
      <small className="lasts">
        <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden>
          <circle cx={8} cy={8} r={6.5} />
          <circle key={code} cx={8} cy={8} r={6.5} pathLength={1} />
        </svg>
        New code in {left} s
      </small>
    </div>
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
        <Sync />
      </div>
      <footer className="dialog-base add-base">
        <small>
          <Sign name="phone" size={14} />
          Comes with the phone app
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
