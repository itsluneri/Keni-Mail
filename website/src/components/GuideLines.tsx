// Decorative guide lines. All of them share FRAME, so the upright lines run on from the hero
// through the whole page.
export const FRAME =
  "absolute inset-x-5 mx-auto max-w-[81.25rem] sm:inset-x-10";

// Hero: solid hairlines with round markers. The gradient goes from near white to royal blue,
// so each line switches between blue and white to stay visible but quiet along its length.
const BLUE = "rgb(38 98 235 / 0.2)";
const WHITE = "rgb(255 255 255 / 0.4)";
const heroLines = {
  left: `linear-gradient(to bottom, transparent, ${BLUE} 6%, ${BLUE} 34%, ${WHITE} 58%)`,
  right: `linear-gradient(to bottom, transparent, ${WHITE} 6%, ${WHITE} 64%, ${BLUE} 80%)`,
};
// The hero's top line belongs to the bar, which takes it along when the page scrolls
export const HERO_TOP_LINE = `linear-gradient(to right, ${BLUE} 66%, ${WHITE} 88%)`;

// Also marks the row ends of the phone menu.
export const DOT =
  "absolute size-[7px] rounded-full bg-white shadow-[0_0_0_1px_rgb(38_98_235/0.45)]";

export function HeroGuideLines() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
    >
      <div className={`${FRAME} inset-y-0`}>
        <div
          className="absolute inset-y-0 left-0 w-px"
          style={{ backgroundImage: heroLines.left }}
        />
        <div
          className="absolute inset-y-0 right-0 w-px"
          style={{ backgroundImage: heroLines.right }}
        />
      </div>
    </div>
  );
}

// White sheet: the hero lines again, in a pale grey. On the blue ending they turn white. They end
// where the round corners of the sheet do
export function SheetLines({ blue }: { blue?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      <div
        className={`${FRAME} inset-y-0 border-x ${blue ? "border-white/30" : "border-sheet-line"}`}
      />
    </div>
  );
}

// Dark area: 1px dashed lines, 6px dashes with 4px gaps
const DASH = "var(--dark-line) 0 6px, transparent 6px 10px";
export const DASHED_DOWN = {
  backgroundImage: `repeating-linear-gradient(to bottom, ${DASH})`,
};
export const DASHED_ACROSS = {
  backgroundImage: `repeating-linear-gradient(to right, ${DASH})`,
};

export function DarkLines() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className={`${FRAME} inset-y-0`}>
        <div className="absolute inset-y-0 left-0 w-px" style={DASHED_DOWN} />
        <div className="absolute inset-y-0 right-0 w-px" style={DASHED_DOWN} />
      </div>
    </div>
  );
}

// The same line between stacked items, on screens too narrow for columns
export function StackedRule({
  dark,
  className = "",
}: {
  dark?: boolean;
  className?: string;
}) {
  return (
    <li aria-hidden="true" className={`-mx-5 sm:-mx-10 lg:hidden ${className}`}>
      <Rule dark={dark} />
    </li>
  );
}

// A line across the page, with a marker wherever it meets an upright one: round on white,
// square on dark. Columns exist from the large breakpoint on, and so do their markers.
// With `inside` it stays within its own column, from one upright line to the next.
export function Rule({
  columns = 1,
  stops = Array.from({ length: columns + 1 }, (_, i) => i / columns),
  dark,
  blue,
  inside,
}: {
  columns?: number;
  stops?: number[];
  dark?: boolean;
  blue?: boolean;
  inside?: boolean;
}) {
  const marker = dark
    ? "absolute -top-1 -ml-1 size-[9px] rounded-[1.5px] bg-[#6d707c] shadow-[0_0_0_4px_var(--dark)]"
    : `${DOT} -top-[3px] -ml-[3px]`;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative z-10 h-px ${dark ? "" : blue ? "bg-white/30" : "bg-sheet-line"}`}
      style={dark ? DASHED_ACROSS : undefined}
    >
      <div className={inside ? "absolute inset-0" : `${FRAME} inset-y-0`}>
        {stops.map((stop) => (
          <span
            key={stop}
            className={`${marker} ${stop % 1 ? "max-lg:hidden" : ""}`}
            style={{ left: `calc(${stop * 100}% - ${stop ? 1 : 0}px)` }}
          />
        ))}
      </div>
    </div>
  );
}
