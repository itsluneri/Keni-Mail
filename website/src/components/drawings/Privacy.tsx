import { type CSSProperties, Fragment } from "react";
import { FACTS } from "@/components/facts";
import {
  above,
  area,
  edge,
  floor,
  front,
  inset,
  line,
  roundedRect,
} from "@/components/drawings/iso";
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
} from "@/components/drawings/parts";

const BLUE = "fill-(--accent)";

// A laptop with the mail filed inside it, one letter pulled out
export function Laptop() {
  const w = 196;
  const top = 15;
  const screen = { w: w - 14, h: 122, r: 9 };
  const face = front(7, 13, top + screen.h);
  const slot = { w: w - 28, h: 89, r: 7 };
  const opening = floor(14, 30, top);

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
        className={`fill-(--top) ${DETAIL}`}
      />
      <Envelope
        on={inset(face, screen.w / 2 - 24, 43)}
        w={48}
        h={34}
        r={6}
        fold={20}
      />

      <path
        d={roundedRect(opening, slot)}
        className={`fill-(--deep) ${LINE}`}
      />
      <clipPath id="laptop-slot">
        <path d={above(opening, slot)} />
      </clipPath>
      <g clipPath="url(#laptop-slot)">
        {Array.from({ length: 9 }, (_, i) => {
          const letter = { w: slot.w - 12, h: 96, fold: 27 };
          const y = 37 + i * 9.5;
          // Pointing at it sends a ripple through the letters, strongest at the blue one
          const away = Math.abs(i - 4);
          return (
            <Lift key={i} by={[0, 0, [20, 9, 5, 2, 0][away]]} wait={away}>
              {away ? (
                <Envelope on={front(20, y, top + 27)} {...letter} />
              ) : (
                <Moving from={[0, 0, -36]}>
                  <Envelope
                    on={front(20, y, top + 63)}
                    {...letter}
                    tone="accent"
                  />
                </Moving>
              )}
            </Lift>
          );
        })}
      </g>
      <path d={edge(opening, slot, -45, 135)} className={LINE} />
    </Drawing>
  );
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
  );

// A server with a drawer for your mail. It is empty: the letter in it is only an outline.
export function Server() {
  const w = 118;
  const d = 98;
  const h = 174;
  const face = front(14, d, h - 15);
  const wide = w - 28;
  const drawer = { h: 36, top: h - 15 - 33, length: 104, out: 48 };
  const y = d + drawer.out - drawer.length;
  const well = { w: wide - 12, h: drawer.length - 12, r: 4 };
  const rim = floor(20, y + 6, drawer.top);
  const bottom = floor(20, y + 6, drawer.top - 13);
  const letter = inset(bottom, 11, drawer.length - 54);

  return (
    <Drawing view={[-136, -178, 246, 292]}>
      <Plate at={[0, 0, 0]} w={w} d={d} h={h} r={11} />
      <path
        d={roundedRect(floor(9, 9, h), { w: w - 18, h: d - 18, r: 6 })}
        className={DETAIL}
      />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={line([w, d - 15 - i * 9.5, h - 22], [w, d - 15 - i * 9.5, 22])}
          className={DETAIL}
        />
      ))}
      {[0, 77, 110].map((v, row) => {
        const bay = inset(face, 0, v);
        return (
          <g key={v} className={DETAIL}>
            <path d={roundedRect(bay, { w: wide, h: 26, r: 5 })} />
            <path d={line(bay(10, 13), bay(34, 13))} />
            {[wide - 21, wide - 13].map((u, i) => (
              <path
                key={u}
                className="light"
                style={{ "--wait": row * 2 + i } as CSSProperties}
                d={roundedRect(inset(bay, u, 11), { w: 4, h: 4, r: 2 })}
              />
            ))}
          </g>
        );
      })}
      {/* The hole the drawer comes out of */}
      <path
        d={roundedRect(inset(face, -2, 31), {
          w: wide + 4,
          h: drawer.h + 4,
          r: 5,
        })}
        className={`fill-(--deep) ${LINE}`}
      />
      <clipPath id="server-front">
        <path
          d={before(12, wide + 4, d, drawer.top - drawer.h - 2, drawer.top + 1)}
        />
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
            <path
              d={roundedRect(rim, well)}
              className={`fill-(--accent-right) ${ACCENT}`}
            />
            <g clipPath="url(#server-drawer)">
              <path
                d={roundedRect(bottom, well)}
                className={`fill-(--accent-top) ${ACCENT}`}
              />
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
              d={roundedRect(
                front(14 + wide / 2 - 13, d + drawer.out, drawer.top - 23),
                { w: 26, h: 6, r: 3 },
              )}
              className={`fill-(--accent-right) ${ACCENT}`}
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
  );
}

// A card reader. The card goes in, it says that this was all, and a receipt comes out.
export function CardReader() {
  const w = 128;
  const d = 186;
  const h = 26;
  const top = floor(0, 0, h);
  const screen = inset(top, 14, 36);
  const slot = { w: 92, h: 11, r: 5 };
  const opening = floor(18, 12, h);
  const paper = 80;
  const out = 30;
  const sheet = front(24, 18, h + out);
  const card = { x: 22, w: 84, out: 54, length: 100, z: 9 };
  const print = floor(card.x, d + card.out - card.length, card.z + 4);
  const teeth = 10;

  return (
    <Drawing view={[-190, -88, 304, 250]}>
      <Plate at={[0, 0, 0]} w={w} d={d} h={h} r={17} />
      <path
        d={roundedRect(screen, { w: 100, h: 54, r: 8 })}
        className={`fill-(--accent-left) ${ACCENT}`}
      />
      <g className="unpaid">
        <Label on={screen} u={50} v={22} size={20} className={BLUE}>
          {FACTS.price}
        </Label>
        <Label on={screen} u={50} v={41} size={11} className={BLUE}>
          just once
        </Label>
      </g>
      <g className="paid">
        <path
          d={line(screen(17, 29), screen(24, 35), screen(27, 14))}
          strokeWidth={2.25}
          className={ACCENT}
        />
        <Label on={screen} u={64} v={27} size={20} className={BLUE}>
          Paid
        </Label>
      </g>
      {Array.from({ length: 9 }, (_, i) => (
        <Plate
          key={i}
          at={[16 + (i % 3) * 34, 102 + Math.floor(i / 3) * 25, h]}
          w={28}
          d={18}
          h={3}
          r={5}
          tone={i === 8 ? "accent" : "plain"}
        />
      ))}

      <path
        d={roundedRect(opening, slot)}
        className={`fill-(--deep) ${LINE}`}
      />
      <clipPath id="reader-top">
        <path d={above(opening, slot)} />
      </clipPath>
      <g clipPath="url(#reader-top)">
        <Lift by={[0, 0, 34]} wait={7}>
          <Moving from={[0, 0, -30]}>
            <path
              d={area(
                ...Array.from({ length: teeth * 2 + 1 }, (_, i) =>
                  sheet((i * paper) / (teeth * 2), i % 2 ? 0 : 4.5),
                ),
                sheet(paper, out + 60),
                sheet(0, out + 60),
              )}
              className={`fill-(--top) ${LINE}`}
            />
            {[
              ["Keni", FACTS.price, 19],
              ["Every month", "$0", 42],
            ].map(([name, price, v]) => (
              <Fragment key={name}>
                <Label on={sheet} u={7} v={Number(v)} size={8.5} anchor="start">
                  {name}
                </Label>
                <Label
                  on={sheet}
                  u={paper - 7}
                  v={Number(v)}
                  size={8.5}
                  anchor="end"
                >
                  {price}
                </Label>
              </Fragment>
            ))}
          </Moving>
        </Lift>
      </g>
      <path d={edge(opening, slot, -45, 135)} className={LINE} />

      <path
        d={roundedRect(front(card.x - 3, d, card.z + 7), {
          w: card.w + 6,
          h: 10,
          r: 3,
        })}
        className={`fill-(--deep) ${LINE}`}
      />
      <clipPath id="reader-front">
        <path d={before(card.x - 2, card.w + 4, d, 0, card.z + 4.5)} />
      </clipPath>
      <g clipPath="url(#reader-front)">
        <Lift by={[0, -24, 0]}>
          <Moving from={[0, 40, 0]}>
            <Plate
              at={[card.x, d + card.out - card.length, card.z]}
              w={card.w}
              d={card.length}
              h={4}
              r={8}
              tone="accent"
            />
            <Label
              on={print}
              u={11}
              v={card.length - 16}
              size={12}
              anchor="start"
              className={BLUE}
            >
              Card
            </Label>
            {[0, 9].map((u) => (
              <path
                key={u}
                d={roundedRect(
                  inset(print, card.w - 29 + u, card.length - 22),
                  { w: 13, h: 13, r: 6.5 },
                )}
                className={ACCENT}
              />
            ))}
          </Moving>
        </Lift>
      </g>
    </Drawing>
  );
}
