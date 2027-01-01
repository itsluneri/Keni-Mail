// Turns 3D coordinates into isometric SVG paths: x runs right and down, y left and down, z up.
// One unit is one pixel.
export type Point = [x: number, y: number, z: number];

// A flat surface to draw on. u runs along it, v across it.
export type Surface = (u: number, v: number) => Point;

export const floor =
  (x: number, y: number, z: number): Surface =>
  (u, v) => [x + u, y + v, z];

// Upright, and turned to the viewer's left
export const front =
  (x: number, y: number, z: number): Surface =>
  (u, v) => [x + u, y, z - v];

// Upright, and turned to the viewer's right
export const side =
  (x: number, y: number, z: number): Surface =>
  (u, v) => [x, y - u, z - v];

export const inset =
  (on: Surface, du: number, dv: number): Surface =>
  (u, v) =>
    on(u + du, v + dv);

export const move =
  (on: Surface, by: Point): Surface =>
  (u, v) => {
    const [x, y, z] = on(u, v);
    return [x + by[0], y + by[1], z + by[2]];
  };

const short = (n: number) => Math.round(n * 10) / 10;

export const flat = ([x, y, z]: Point): [number, number] => [
  (x - y) * 0.8660254,
  (x + y) / 2 - z,
];

export const at = (point: Point) => flat(point).map(short).join(" ");

export const line = (...points: Point[]) => `M${points.map(at).join("L")}`;

export const area = (...points: Point[]) => `${line(...points)}Z`;

// Lays flat artwork, such as text, onto a surface
export function matrix(on: Surface, u: number, v: number) {
  const [ox, oy] = flat(on(u, v));
  const [ux, uy] = flat(on(u + 1, v));
  const [vx, vy] = flat(on(u, v + 1));
  const values = [ux - ox, uy - oy, vx - ox, vy - oy, ox, oy];
  return `matrix(${values.map((n) => Math.round(n * 1000) / 1000).join(" ")})`;
}

// Corners go clockwise from the one furthest along both u and v
type Corners = [number, number, number, number];
export type Size = { w: number; h: number; r: number | Corners };

type Curve = { start: string; path: string };

const radians = (degrees: number) => (degrees * Math.PI) / 180;

// Part of one rounded corner. 0° points along u, 90° along v.
function corner(on: Surface, { w, h, r }: Size, from: number, to: number) {
  const quarter = Math.floor(((((from + to) / 2) % 360) + 360) / 90) % 4;
  const radius = typeof r === "number" ? r : r[quarter];
  const cu = quarter === 1 || quarter === 2 ? radius : w - radius;
  const cv = quarter === 2 || quarter === 3 ? radius : h - radius;
  const pull = (4 / 3) * Math.tan(radians(to - from) / 4) * radius;
  const spot = (angle: number, along: number) => {
    const [cos, sin] = [Math.cos(radians(angle)), Math.sin(radians(angle))];
    return at(
      on(cu + radius * cos - along * sin, cv + radius * sin + along * cos),
    );
  };
  return {
    start: spot(from, 0),
    path: `C${spot(from, pull)} ${spot(to, -pull)} ${spot(to, 0)}`,
  };
}

const join = (curves: Curve[]) =>
  curves.map(({ start, path }) => start + path).join("L");

export const roundedRect = (on: Surface, size: Size) =>
  `M${join([0, 90, 180, 270].map((a) => corner(on, size, a, a + 90)))}Z`;

// The outline of a rounded rectangle between two angles, in either direction
function rim(on: Surface, size: Size, from: number, to: number) {
  const curves: Curve[] = [];
  const forward = to > from;
  for (let a = from; a !== to;) {
    const next = forward
      ? Math.min(to, (Math.floor(a / 90) + 1) * 90)
      : Math.max(to, (Math.ceil(a / 90) - 1) * 90);
    curves.push(corner(on, size, a, next));
    a = next;
  }
  return curves;
}

export const edge = (on: Surface, size: Size, from: number, to: number) =>
  `M${join(rim(on, size, from, to))}`;

// The area a rounded rectangle covers when it is pushed along "by"
export function sweep(
  on: Surface,
  by: Point,
  size: Size,
  from: number,
  to: number,
) {
  const far = rim(move(on, by), size, to, from);
  return `M${join(rim(on, size, from, to))}L${join(far)}Z`;
}

// The outline of that area, without the side it was pushed from
export function hem(
  on: Surface,
  by: Point,
  size: Size,
  from: number,
  to: number,
) {
  const near = rim(on, size, to, from);
  const last = near[near.length - 1].path.split(" ").slice(-2).join(" ");
  const far = rim(move(on, by), size, to, from);
  return `M${near[0].start}L${join(far)}L${last}`;
}

// What stays visible of things that stick out of an opening in the floor
export const above = (opening: Surface, size: Size) =>
  sweep(opening, [0, 0, 400], size, -45, 135) + roundedRect(opening, size);
