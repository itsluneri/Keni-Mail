import { floor, front, line, roundedRect } from "@/components/drawings/iso";
import {
  DETAIL,
  Drawing,
  Envelope,
  Lift,
  Plate,
} from "@/components/drawings/parts";

// An open book. A letter stands up from its pages, like in a pop-up book.
export function Book() {
  const w = 236;
  const d = 156;
  const cover = 5;
  const thick = 14;
  const top = cover + thick;
  const middle = w / 2;
  const page = { w: middle - 7, d: d - 14 };
  const letter = { w: 100, h: 68 };
  const y = 70;

  // Lines of text: where they start on the page, and how long they are
  const text = (x: number, lines: [v: number, length: number][]) =>
    lines.map(([v, length]) => (
      <path
        key={v}
        d={line([x + 13, 7 + v, top], [x + 13 + length, 7 + v, top])}
        className={DETAIL}
      />
    ));

  return (
    <Drawing view={[-140, -66, 350, 268]}>
      <Plate at={[0, 0, 0]} w={w} d={d} h={cover} r={9} />
      {[7, middle].map((x) => (
        <g key={x}>
          <Plate at={[x, 7, cover]} w={page.w} d={page.d} h={thick} r={5} />
          {/* The single pages, seen from the side */}
          {[4.7, 9.3].map((z) => (
            <path
              key={z}
              d={line(
                [x + 5, 7 + page.d, cover + z],
                [x + page.w - 5, 7 + page.d, cover + z],
              )}
              className={DETAIL}
            />
          ))}
        </g>
      ))}
      {[4.7, 9.3].map((z) => (
        <path
          key={z}
          d={line([w - 7, 12, cover + z], [w - 7, 2 + page.d, cover + z])}
          className={DETAIL}
        />
      ))}
      {text(7, [
        [34, 84],
        [45, 78],
        [56, 62],
        [84, 86],
        [95, 80],
        [106, 84],
        [117, 48],
      ])}
      <path
        d={roundedRect(floor(middle + 13, 20, top), { w: 84, h: 40, r: 5 })}
        className={DETAIL}
      />
      {text(middle, [
        [84, 82],
        [95, 86],
        [106, 74],
        [117, 60],
      ])}
      <Lift by={[0, 0, 16]}>
        <Envelope
          on={front(middle - letter.w / 2, y, top + letter.h)}
          w={letter.w}
          h={letter.h}
          r={6}
          fold={38}
          tone="accent"
        />
      </Lift>
    </Drawing>
  );
}
