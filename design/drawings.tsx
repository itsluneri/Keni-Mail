import type { CSSProperties } from 'react'
import { above, area, edge, floor, front, inset, line, roundedRect } from './iso.ts'
import {
  ACCENT,
  DASHED,
  DETAIL,
  Drawing,
  Envelope,
  Label,
  Lift,
  LINE,
  Moving,
  Panel,
  Plate,
} from './drawn.tsx'

const BLUE = 'f-accent'

// A laptop with the mail filed inside it, one letter pulled out
export function Laptop() {
  const w = 196
  const top = 15
  const screen = { w: w - 14, h: 122, r: 9 }
  const face = front(7, 13, top + screen.h)
  const slot = { w: w - 28, h: 89, r: 7 }
  const opening = floor(14, 30, top)

  return (
    <Drawing view={[-112, -131, 279, 292]}>
      <Plate at={[0, 0, 0]} w={w} d={132} h={top} r={13} />
      <Panel on={face} size={screen} depth={6} />
      <path
        d={roundedRect(inset(face, 7, 7), {
          w: screen.w - 14,
          h: screen.h - 14,
          r: 5,
        })}
        className={`f-top ${DETAIL}`}
      />
      <Envelope on={inset(face, screen.w / 2 - 24, 43)} w={48} h={34} r={6} fold={20} />

      <path d={roundedRect(opening, slot)} className={`f-deep ${LINE}`} />
      <clipPath id="laptop-slot">
        <path d={above(opening, slot)} />
      </clipPath>
      <g clipPath="url(#laptop-slot)">
        {Array.from({ length: 9 }, (_, i) => {
          const letter = { w: slot.w - 12, h: 96, fold: 27 }
          const y = 37 + i * 9.5
          // Pointing at it sends a ripple through the letters, strongest at the blue one
          const away = Math.abs(i - 4)
          return (
            <Lift key={i} by={[0, 0, [20, 9, 5, 2, 0][away]!]} wait={away}>
              {away ? (
                <Envelope on={front(20, y, top + 27)} {...letter} />
              ) : (
                <Moving from={[0, 0, -36]}>
                  <Envelope on={front(20, y, top + 63)} {...letter} tone="accent" />
                </Moving>
              )}
            </Lift>
          )
        })}
      </g>
      <path d={edge(opening, slot, -45, 135)} className={LINE} />
    </Drawing>
  )
}

// What sticks out of an upright front at y, between two heights
const before = (x: number, w: number, y: number, low: number, high: number) =>
  area(
    [x, y, high],
    [x + w, y, high],
    [x + w, y, low],
    [x + w, y + 200, low],
    [x, y + 200, low],
    [x, y + 200, high],
  )

// A server with a drawer for your mail. It is empty: the letter in it is only an outline.
export function Server() {
  const w = 118
  const d = 98
  const h = 174
  const face = front(14, d, h - 15)
  const wide = w - 28
  const drawer = { h: 36, top: h - 15 - 33, length: 104, out: 48 }
  const y = d + drawer.out - drawer.length
  const well = { w: wide - 12, h: drawer.length - 12, r: 4 }
  const rim = floor(20, y + 6, drawer.top)
  const bottom = floor(20, y + 6, drawer.top - 13)
  const letter = inset(bottom, 11, drawer.length - 54)

  return (
    <Drawing view={[-136, -178, 246, 292]}>
      <Plate at={[0, 0, 0]} w={w} d={d} h={h} r={11} />
      <path d={roundedRect(floor(9, 9, h), { w: w - 18, h: d - 18, r: 6 })} className={DETAIL} />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={line([w, d - 15 - i * 9.5, h - 22], [w, d - 15 - i * 9.5, 22])}
          className={DETAIL}
        />
      ))}
      {[0, 77, 110].map((v, row) => {
        const bay = inset(face, 0, v)
        return (
          <g key={v} className={DETAIL}>
            <path d={roundedRect(bay, { w: wide, h: 26, r: 5 })} />
            <path d={line(bay(10, 13), bay(34, 13))} />
            {[wide - 21, wide - 13].map((u, i) => (
              <path
                key={u}
                className="light"
                style={{ '--wait': row * 2 + i } as CSSProperties}
                d={roundedRect(inset(bay, u, 11), { w: 4, h: 4, r: 2 })}
              />
            ))}
          </g>
        )
      })}
      {/* The hole the drawer comes out of */}
      <path
        d={roundedRect(inset(face, -2, 31), {
          w: wide + 4,
          h: drawer.h + 4,
          r: 5,
        })}
        className={`f-deep ${LINE}`}
      />
      <clipPath id="server-front">
        <path d={before(12, wide + 4, d, drawer.top - drawer.h - 2, drawer.top + 1)} />
      </clipPath>
      <clipPath id="server-drawer">
        <path d={roundedRect(rim, well)} />
      </clipPath>
      <g clipPath="url(#server-front)">
        <Lift by={[0, 22, 0]}>
          <Moving from={[0, -44, 0]}>
            <Plate
              at={[14, y, drawer.top - drawer.h]}
              w={wide}
              d={drawer.length}
              h={drawer.h}
              r={5}
              tone="accent"
            />
            <path d={roundedRect(rim, well)} className={`f-accent-right ${ACCENT}`} />
            <g clipPath="url(#server-drawer)">
              <path d={roundedRect(bottom, well)} className={`f-accent-top ${ACCENT}`} />
            </g>
            <Label
              on={front(14, d + drawer.out, drawer.top)}
              u={wide / 2}
              v={13}
              size={12}
              className={BLUE}
            >
              Your mail
            </Label>
            <path
              d={roundedRect(front(14 + wide / 2 - 13, d + drawer.out, drawer.top - 23), {
                w: 26,
                h: 6,
                r: 3,
              })}
              className={`f-accent-right ${ACCENT}`}
            />
          </Moving>
        </Lift>
      </g>
      {/* The letter that isn't there */}
      <clipPath id="server-letter">
        <path d={above(rim, well)} />
      </clipPath>
      <Lift by={[0, 22, 0]}>
        <Moving from={[0, -44, 0]}>
          <g clipPath="url(#server-letter)">
            <g className={ACCENT} {...DASHED}>
              <path d={roundedRect(letter, { w: 56, h: 34, r: 4 })} />
              <path d={line(letter(1, 1), letter(28, 19), letter(55, 1))} />
            </g>
          </g>
        </Moving>
      </Lift>
    </Drawing>
  )
}

// The window of the app, lying on the floor. What stands in blue are the mailboxes.
export function Layout({ side }: { side?: boolean }) {
  const [w, d, h] = [206, 146, 9]
  const top = floor(0, 0, h)
  const paper = inset(top, side ? 60 : 9, side ? 9 : 36)
  const wide = w - (side ? 69 : 18)
  const tall = d - (side ? 18 : 45)
  const rows = side ? 6 : 5
  return (
    <Drawing view={[-134, -30, 320, 214]}>
      <Plate at={[0, 0, 0]} w={w} d={d} h={h} r={13} />
      <path d={roundedRect(paper, { w: wide, h: tall, r: 8 })} className={`f-top ${DETAIL}`} />
      {Array.from({ length: rows }, (_, i) => (
        <g key={i}>
          <path
            d={roundedRect(inset(paper, 11, 11 + i * 18.5), { w: 5, h: 5, r: 2.5 })}
            className={DETAIL}
          />
          <path
            d={line(
              paper(24, 13.5 + i * 18.5),
              paper(wide * (0.86 - ((i * 7) % 5) / 14), 13.5 + i * 18.5),
            )}
            className={DETAIL}
          />
        </g>
      ))}
      {[0, 1, 2].map((i) => (
        <Lift key={i} by={[0, 0, 8]} wait={i}>
          <Moving from={side ? [0, -20, 0] : [-24, 0, 0]}>
            <Plate
              at={side ? [9, 12 + i * 23, h] : [11 + i * 45, 11, h]}
              w={side ? 42 : 38}
              d={15}
              h={i ? 2 : 6}
              r={5}
              tone={i ? 'plain' : 'accent'}
            />
          </Moving>
        </Lift>
      ))}
    </Drawing>
  )
}

// The AI is a chip in this computer. A letter goes in, and a short one comes out.
export function Chip() {
  const size = 122
  const legs = Array.from({ length: 6 }, (_, i) => 19 + i * 17)
  return (
    <Drawing view={[-150, -56, 300, 206]}>
      {legs.map((at) => (
        <g key={at} className={LINE}>
          <path d={line([size, at, 9], [size + 13, at, 9], [size + 13, at, 0])} />
          <path d={line([at, size, 9], [at, size + 13, 9], [at, size + 13, 0])} />
        </g>
      ))}
      <Plate at={[0, 0, 4]} w={size} d={size} h={13} r={11} />
      <path
        d={roundedRect(floor(9, 9, 17), { w: size - 18, h: size - 18, r: 6 })}
        className={DETAIL}
      />
      <Lift by={[0, 0, 14]}>
        <Moving from={[0, 0, 26]}>
          <Plate at={[30, 30, 17]} w={62} d={62} h={9} r={10} tone="accent" />
          <Label on={floor(30, 30, 26)} u={31} v={31} size={24} className={BLUE}>
            AI
          </Label>
        </Moving>
      </Lift>
    </Drawing>
  )
}
