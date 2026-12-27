export type Logo = { src: string; tone: 'whole' | 'dark' | 'light' | 'free' }

const SIDE = 96
const EDGE = 2

const load = (src: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const image = new Image()
    image.onload = () => done(image)
    image.onerror = () => fail(new Error('unreadable'))
    image.src = src
  })

type Pixel = [number, number, number, number]

const near = (a: Pixel, b: Pixel, by: number) =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < by

const lightness = (one: Pixel) => (one[0] * 0.299 + one[1] * 0.587 + one[2] * 0.114) / 255

function sheet(side = SIDE) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  if (!pen) throw new Error('no canvas')
  pen.imageSmoothingQuality = 'high'
  return { canvas, pen }
}

function bounds(data: Uint8ClampedArray, side: number) {
  let left = side
  let top = side
  let right = -1
  let bottom = -1
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++)
      if ((data[(y * side + x) * 4 + 3] ?? 0) > 24) {
        if (x < left) left = x
        if (x > right) right = x
        if (y < top) top = y
        if (y > bottom) bottom = y
      }
  return right < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 }
}

function corners(data: Uint8ClampedArray, clear: (one: Pixel) => boolean) {
  const hit = new Uint8Array(SIDE * SIDE)
  const next = [0, SIDE - 1, SIDE * (SIDE - 1), SIDE * SIDE - 1]
  const at = (index: number): Pixel => [
    data[index * 4] ?? 0,
    data[index * 4 + 1] ?? 0,
    data[index * 4 + 2] ?? 0,
    data[index * 4 + 3] ?? 0,
  ]
  let count = 0
  while (next.length) {
    const index = next.pop() ?? 0
    if (hit[index] || !clear(at(index))) continue
    hit[index] = 1
    count++
    const x = index % SIDE
    if (x > 0) next.push(index - 1)
    if (x < SIDE - 1) next.push(index + 1)
    if (index >= SIDE) next.push(index - SIDE)
    if (index < SIDE * (SIDE - 1)) next.push(index + SIDE)
  }
  return { hit, share: count / (SIDE * SIDE) }
}

export async function refine(source: string): Promise<Logo> {
  const image = await load(source)
  const wide = image.naturalWidth || SIDE
  const high = image.naturalHeight || SIDE
  const first = sheet(192)
  const scale = 192 / Math.max(wide, high)
  first.pen.drawImage(
    image,
    (192 - wide * scale) / 2,
    (192 - high * scale) / 2,
    wide * scale,
    high * scale,
  )
  const box = bounds(first.pen.getImageData(0, 0, 192, 192).data, 192)
  if (!box) throw new Error('empty')
  const ratio = box.width / box.height
  if (ratio > 2.6 || ratio < 0.38) throw new Error('not a symbol')

  const { canvas, pen } = sheet()
  const size = Math.max(box.width, box.height)
  const draw = (part: number) => {
    pen.clearRect(0, 0, SIDE, SIDE)
    const by = (SIDE * part) / size
    pen.drawImage(
      first.canvas,
      box.left,
      box.top,
      box.width,
      box.height,
      (SIDE - box.width * by) / 2,
      (SIDE - box.height * by) / 2,
      box.width * by,
      box.height * by,
    )
  }
  draw(1)
  const shot = pen.getImageData(0, 0, SIDE, SIDE)
  const { data } = shot
  const at = (x: number, y: number): Pixel => {
    const index = (y * SIDE + x) * 4
    return [data[index] ?? 0, data[index + 1] ?? 0, data[index + 2] ?? 0, data[index + 3] ?? 0]
  }
  const mid = SIDE / 2
  const far = SIDE - 1 - EDGE
  const sides = [at(mid, EDGE), at(mid, far), at(EDGE, mid), at(far, mid)]
  const tips = [at(0, 0), at(SIDE - 1, 0), at(0, SIDE - 1), at(SIDE - 1, SIDE - 1)]
  const rim = sides[0] as Pixel
  const solid = sides.every((one) => one[3] > 235)
  const even = solid && sides.every((one) => near(one, rim, 60))
  const bare = tips.every((one) => one[3] < 24)
  const pale = tips.every((one) => one[3] > 235 && lightness(one) > 0.93)

  if (even && (bare || (pale && lightness(rim) < 0.86))) {
    const clear = bare
      ? (one: Pixel) => one[3] < 250
      : (one: Pixel) => !near(one, rim, 70) && lightness(one) > lightness(rim) + 0.05
    const { hit, share } = corners(data, clear)
    if (share < 0.25) {
      for (let index = 0; index < hit.length; index++) {
        const alpha = data[index * 4 + 3] ?? 0
        if (!hit[index] && alpha === 255) continue
        if (hit[index]) for (let i = 0; i < 3; i++) data[index * 4 + i] = rim[i] ?? 0
        data[index * 4 + 3] = 255
      }
      pen.putImageData(shot, 0, 0)
      return { src: canvas.toDataURL('image/png'), tone: 'whole' }
    }
  }

  let seen = 0
  let light = 0
  let solidArea = 0
  let vivid = 0
  for (let index = 0; index < data.length; index += 16) {
    const alpha = data[index + 3] ?? 0
    if (alpha < 128) continue
    const one: Pixel = [data[index] ?? 0, data[index + 1] ?? 0, data[index + 2] ?? 0, alpha]
    seen++
    light += lightness(one)
    if (alpha > 235) solidArea++
    if (Math.max(one[0], one[1], one[2]) - Math.min(one[0], one[1], one[2]) > 70) vivid++
  }
  const area = solidArea / ((SIDE * SIDE) / 4)
  if (area > 0.985) return { src: canvas.toDataURL('image/png'), tone: 'whole' }
  const mean = seen ? light / seen : 0.5
  const color = vivid / Math.max(1, seen)
  const tone = color > 0.3 ? 'free' : mean < 0.42 ? 'dark' : mean > 0.8 ? 'light' : 'free'
  return { src: canvas.toDataURL('image/png'), tone }
}
