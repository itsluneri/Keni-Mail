import type { ReactNode } from "react";
import {
  at,
  flat,
  floor,
  line,
  matrix,
  type Point,
  roundedRect,
  type Size,
  type Surface,
  sweep,
} from "@/components/drawings/iso";

// The colours are variables, set in globals.css for light and dark surfaces.
// Solid lines are things that exist. Dashed lines are things that don't.
export const LINE = "stroke-(--line)";
export const DETAIL = "stroke-(--detail)";
export const ACCENT = "stroke-(--accent)";
export const DASHED = { strokeDasharray: "3.5 3.5" };

export type Tone = "plain" | "accent";
const TONES = {
  plain: {
    stroke: LINE,
    fold: DETAIL,
    top: "fill-(--top)",
    left: "fill-(--left)",
    right: "fill-(--right)",
  },
  accent: {
    stroke: ACCENT,
    fold: ACCENT,
    top: "fill-(--accent-top)",
    left: "fill-(--accent-left)",
    right: "fill-(--accent-right)",
  },
};

export function Drawing({
  view,
  scale = 1.12,
  children,
}: {
  view: [x: number, y: number, width: number, height: number];
  scale?: number;
  children: ReactNode;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox={view.join(" ")}
      width={Math.round(view[2] * scale)}
      height={Math.round(view[3] * scale)}
      strokeLinejoin="round"
      strokeLinecap="round"
      className="drawing h-auto max-w-full overflow-visible fill-none"
    >
      {children}
    </svg>
  );
}

const shift = (by: Point) =>
  flat(by)
    .map((n) => `${n.toFixed(1)}px`)
    .join(" ");

// A part that moves while someone points at the drawing. "wait" is its place in line.
export function Lift({
  by,
  wait = 0,
  children,
}: {
  by: Point;
  wait?: number;
  children: ReactNode;
}) {
  return (
    <g
      className="lift"
      style={{ "--by": shift(by), "--wait": wait } as React.CSSProperties}
    >
      {children}
    </g>
  );
}

// A part that slides into place while the drawing scrolls into view. "from" is the way it comes.
export function Moving({
  from,
  children,
}: {
  from: Point;
  children: ReactNode;
}) {
  return (
    <g
      className="moving"
      style={{ "--from": shift(from) } as React.CSSProperties}
    >
      {children}
    </g>
  );
}

// A plate with rounded corners, lying on the floor. "at" is its far corner.
export function Plate({
  at: [x, y, z],
  w,
  d,
  h,
  r,
  tone = "plain",
}: {
  at: Point;
  w: number;
  d: number;
  h: number;
  r: number;
  tone?: Tone;
}) {
  const colors = TONES[tone];
  const top = floor(x, y, z + h);
  const down: Point = [0, 0, -h];
  const size = { w, h: d, r };
  return (
    <>
      <path d={sweep(top, down, size, -45, 45)} className={colors.right} />
      <path d={sweep(top, down, size, 45, 135)} className={colors.left} />
      <path d={sweep(top, down, size, -45, 135)} className={colors.stroke} />
      <path
        d={roundedRect(top, size)}
        className={`${colors.top} ${colors.stroke}`}
      />
    </>
  );
}

// A plate standing up, seen from its front. "on" is the front surface.
export function Panel({
  on,
  size,
  depth,
  tone = "plain",
  face = "left",
}: {
  on: Surface;
  size: Size;
  depth: number;
  tone?: Tone;
  face?: "left" | "top";
}) {
  const colors = TONES[tone];
  const back: Point = [0, -depth, 0];
  return (
    <>
      <path d={sweep(on, back, size, 225, 315)} className={colors.top} />
      <path d={sweep(on, back, size, 315, 405)} className={colors.right} />
      <path d={sweep(on, back, size, 225, 405)} className={colors.stroke} />
      <path
        d={roundedRect(on, size)}
        className={`${colors[face]} ${colors.stroke}`}
      />
    </>
  );
}

// A sheet of paper folded into an envelope, on any surface
export function Envelope({
  on,
  w,
  h,
  r = 5,
  fold = h * 0.55,
  tone = "plain",
}: {
  on: Surface;
  w: number;
  h: number;
  r?: number;
  fold?: number;
  tone?: Tone;
}) {
  const colors = TONES[tone];
  const near = Math.min(7, w / 8);
  const v = fold - (near * fold) / (w / 2);
  return (
    <>
      <path
        d={roundedRect(on, { w, h, r })}
        className={`${colors[tone === "accent" ? "left" : "top"]} ${colors.stroke}`}
      />
      <path
        d={`${line(on(1.5, 1.5), on(w / 2 - near, v))}Q${at(on(w / 2, fold))} ${at(on(w / 2 + near, v))}L${at(on(w - 1.5, 1.5))}`}
        className={colors.fold}
      />
    </>
  );
}

export function Label({
  on,
  u,
  v,
  size = 10,
  anchor = "middle",
  className = "fill-(--text)",
  children,
}: {
  on: Surface;
  u: number;
  v: number;
  size?: number;
  anchor?: "start" | "middle" | "end";
  className?: string;
  children: ReactNode;
}) {
  return (
    <text
      transform={matrix(on, u, v)}
      textAnchor={anchor}
      y={size * 0.36}
      fontSize={size}
      className={`font-medium ${className}`}
    >
      {children}
    </text>
  );
}
