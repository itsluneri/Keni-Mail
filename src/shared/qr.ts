/** Draws a text as a QR code, with the middle of the four levels of safety: 15% of it may be covered. */

/** For each size from 1: how many bytes a block has for repairs, and how many blocks there are. */
const REPAIR = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26]
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]

/** How many dots are left for data once everything that is always there stands. */
function room(version: number) {
  let all = (16 * version + 128) * version + 64
  if (version >= 2) {
    const marks = Math.floor(version / 7) + 2
    all -= (25 * marks - 10) * marks - 55
    if (version >= 7) all -= 36
  }
  return all
}

/** Multiplies in the field that the repairs are calculated in. */
function times(a: number, b: number) {
  let out = 0
  for (let i = 7; i >= 0; i--) {
    out = (out << 1) ^ ((out >>> 7) * 0x11d)
    out ^= ((b >>> i) & 1) * a
  }
  return out
}

function divisor(degree: number) {
  const out = Array.from({ length: degree }, (_, at) => Number(at === degree - 1))
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) out[j] = times(out[j]!, root) ^ (out[j + 1] ?? 0)
    root = times(root, 2)
  }
  return out
}

function repairs(data: number[], by: number[]) {
  const out = by.map(() => 0)
  for (const one of data) {
    const factor = one ^ out.shift()!
    out.push(0)
    by.forEach((it, at) => (out[at]! ^= times(it, factor)))
  }
  return out
}

/** The bytes in the order they are drawn in, and how big the code has to be for them. */
function pack(text: string, least: number) {
  const bytes = [...new TextEncoder().encode(text)]
  for (let version = least; version <= REPAIR.length; version++) {
    const repair = REPAIR[version - 1]!
    const blocks = BLOCKS[version - 1]!
    const raw = Math.floor(room(version) / 8)
    const fits = raw - repair * blocks
    const long = version < 10 ? 8 : 16
    if (4 + long + bytes.length * 8 > fits * 8) continue
    const bits: number[] = []
    const put = (value: number, count: number) => {
      for (let i = count - 1; i >= 0; i--) bits.push((value >>> i) & 1)
    }
    put(4, 4)
    put(bytes.length, long)
    for (const one of bytes) put(one, 8)
    put(0, Math.min(4, fits * 8 - bits.length))
    put(0, (8 - (bits.length % 8)) % 8)
    for (let fill = 0xec; bits.length < fits * 8; fill ^= 0xec ^ 0x11) put(fill, 8)
    const data = Array.from({ length: fits }, (_, at) =>
      bits.slice(at * 8, at * 8 + 8).reduce((sum, bit) => sum * 2 + bit, 0),
    )
    // Every block is as long as the others or one shorter, and they are drawn mixed.
    const short = blocks - (raw % blocks)
    const size = Math.floor(raw / blocks) - repair
    const by = divisor(repair)
    let at = 0
    const all = Array.from({ length: blocks }, (_, nth) => {
      const some = data.slice(at, (at += size + (nth < short ? 0 : 1)))
      return { some, more: repairs(some, by) }
    })
    const out: number[] = []
    for (let i = 0; i <= size; i++)
      for (const { some } of all) if (i < some.length) out.push(some[i]!)
    for (let i = 0; i < repair; i++) for (const { more } of all) out.push(more[i]!)
    return { version, bytes: out }
  }
  throw new Error('This is too long for a code.')
}

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

/** How hard it is to read. Long lines, full squares and false corners make it harder. */
function trouble(dots: boolean[][]) {
  const size = dots.length
  let sum = 0
  let dark = 0
  for (const turned of [false, true])
    for (let y = 0; y < size; y++) {
      const line = Array.from({ length: size }, (_, x) => (turned ? dots[x]![y]! : dots[y]![x]!))
      for (let x = 0, run = 0; x < size; x++) {
        run = x && line[x] === line[x - 1] ? run + 1 : 1
        if (run === 5) sum += 3
        else if (run > 5) sum++
        if (!turned && line[x]) dark++
      }
      const text = `0000${line.map(Number).join('')}0000`
      for (const corner of ['00001011101', '10111010000'])
        for (let at = text.indexOf(corner); at >= 0; at = text.indexOf(corner, at + 1)) sum += 40
    }
  for (let y = 1; y < size; y++)
    for (let x = 1; x < size; x++) {
      const one = dots[y]![x]
      if (one === dots[y]![x - 1] && one === dots[y - 1]![x] && one === dots[y - 1]![x - 1])
        sum += 3
    }
  return sum + (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10
}

/** The code as lines of dots. It needs a light edge of four dots around it. A bigger one than it has to be (`least`,
    from 1 to 20) has more room for repairs, when something lies on top of it. */
export function qr(text: string, mask?: number, least = 1): boolean[][] {
  const { version, bytes } = pack(text, least)
  const size = version * 4 + 17
  const dots = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  const fixed = dots.map((line) => [...line])
  const set = (x: number, y: number, on: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return
    dots[y]![x] = on
    fixed[y]![x] = true
  }
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [x, y] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ] as const)
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const far = Math.max(Math.abs(dx), Math.abs(dy))
        set(x + dx, y + dy, far !== 2 && far !== 4)
      }
  if (version > 1) {
    const count = Math.floor(version / 7) + 2
    const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2
    const at = Array.from({ length: count }, (_, i) => (i ? size - 7 - (count - 1 - i) * step : 6))
    at.forEach((x, i) =>
      at.forEach((y, j) => {
        const corner = (!i && !j) || (!i && j === count - 1) || (i === count - 1 && !j)
        for (let dy = -2; !corner && dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++)
            set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }),
    )
  }
  if (version >= 7) {
    let rest = version
    for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25)
    const bits = (version << 12) | rest
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, on)
      set(b, a, on)
    }
  }
  /** Says twice which level and which mask it has. */
  const sign = (nth: number) => {
    let rest = nth
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537)
    const bits = ((nth << 10) | rest) ^ 0x5412
    const on = (i: number) => ((bits >>> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(8, i, on(i))
    set(8, 7, on(6))
    set(8, 8, on(7))
    set(7, 8, on(8))
    for (let i = 9; i < 15; i++) set(14 - i, 8, on(i))
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, on(i))
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, on(i))
    set(8, size - 8, true)
  }
  sign(0)
  let nth = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let i = 0; i < size; i++)
      for (const x of [right, right - 1]) {
        const y = (right + 1) & 2 ? i : size - 1 - i
        if (fixed[y]![x]) continue
        dots[y]![x] = (((bytes[nth >>> 3] ?? 0) >>> (7 - (nth & 7))) & 1) === 1
        nth++
      }
  }
  const through = (one: number) => {
    sign(one)
    return dots.map((line, y) =>
      line.map((on, x) => (fixed[y]![x] ? on : on !== MASKS[one]!(x, y))),
    )
  }
  if (mask !== undefined) return through(mask)
  const all = MASKS.map((_, one) => through(one))
  const worst = all.map(trouble)
  return all[worst.indexOf(Math.min(...worst))]!
}
