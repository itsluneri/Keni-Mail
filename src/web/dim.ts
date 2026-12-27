type Color = { h: number; s: number; l: number; a: number }

function read(text: string): Color | null {
  const found = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?\)/.exec(text)
  if (!found) return null
  const [r = 0, g = 0, b = 0] = [found[1], found[2], found[3]].map((one) => Number(one) / 255)
  const a = found[4] === undefined ? 1 : Number(found[4])
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (!d) return { h: 0, s: 0, l, a }
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s, l, a }
}

const write = ({ h, s, l, a }: Color) =>
  `hsl(${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}% / ${a})`

const chroma = ({ s, l }: Color) => s * (1 - Math.abs(2 * l - 1))
const pale = (color: Color) => color.l > 0.86 || (chroma(color) < 0.18 && color.l > 0.42)
const plain = (color: Color) => chroma(color) < 0.07

const GREY = { h: 240, s: 0.034 }
const PAPER = 0.114
const GROUND = 0.078

type Layer = { was: number; now: number }

function lay(color: Color, under: Layer | null): Layer {
  if (!under) return { was: color.l, now: color.l > 0.985 && plain(color) ? PAPER : GROUND }
  const step = color.l - under.was
  if (Math.abs(step) < 0.008) return { was: color.l, now: under.now }
  const up = step > 0 ? 0.042 : Math.min(0.11, 0.03 - step * 0.8)
  return { was: color.l, now: Math.min(0.32, under.now + up) }
}

const paint = (color: Color, l: number): Color =>
  plain(color) ? { ...GREY, l, a: color.a } : { h: color.h, s: 0.3, l: l + 0.05, a: color.a }

const letters = (color: Color): Color =>
  chroma(color) < 0.18
    ? { ...GREY, a: color.a, l: color.l < 0.6 ? 0.94 - color.l * 0.62 : color.l }
    : { ...color, s: Math.min(color.s, 0.9), l: Math.max(color.l, 0.68) }

const EDGES = ['Top', 'Right', 'Bottom', 'Left'] as const

export function dim(page: Document) {
  const view = page.defaultView
  if (!view) return
  const jobs: (() => void)[] = []
  const walk = (it: HTMLElement, flipped: boolean, under: Layer | null) => {
    const style = view.getComputedStyle(it)
    if (style.display === 'none') return
    const back = read(style.backgroundColor)
    const pictured = style.backgroundImage !== 'none'
    let now = flipped
    let layer = under
    if (pictured && /url\(/.test(style.backgroundImage)) now = false
    else if (back && back.a > 0.05) {
      now = pale(back)
      if (now) {
        const next = lay(back, under)
        layer = next
        jobs.push(() =>
          it.style.setProperty('background', write(paint(back, next.now)), 'important'),
        )
      }
    }
    const ink = read(style.color)
    if (ink) {
      const next = now ? write(letters(ink)) : style.color
      jobs.push(() => it.style.setProperty('color', next, 'important'))
    }
    if (now)
      for (const edge of EDGES) {
        if (style[`border${edge}Style`] === 'none') continue
        const line = read(style[`border${edge}Color`])
        if (!line || line.a <= 0.05 || !pale(line)) continue
        const l = Math.min(0.34, (layer?.now ?? PAPER) + 0.07 + (1 - line.l) * 0.12)
        jobs.push(() =>
          it.style.setProperty(
            `border-${edge.toLowerCase()}-color`,
            write(paint(line, l)),
            'important',
          ),
        )
      }
    if (now && it instanceof view.HTMLImageElement) it.dataset['dim'] = ''
    for (const child of it.children) walk(child as HTMLElement, now, layer)
  }
  walk(page.body, true, null)
  jobs.forEach((run) => run())
  for (const image of page.images) if (image.complete) lift(image)
}

const SIDE = 40

export function lift(image: HTMLImageElement) {
  if (image.dataset['dim'] === undefined || !image.naturalWidth) return
  delete image.dataset['dim']
  const pen = new OffscreenCanvas(SIDE, SIDE).getContext('2d', { willReadFrequently: true })
  if (!pen) return
  try {
    pen.drawImage(image, 0, 0, SIDE, SIDE)
    const { data } = pen.getImageData(0, 0, SIDE, SIDE)
    let clear = 0
    let solid = 0
    let dark = 0
    for (let at = 0; at < data.length; at += 4) {
      const [r = 0, g = 0, b = 0, a = 0] = data.subarray(at, at + 4)
      if (a < 40) clear++
      if (a < 140) continue
      solid++
      if (Math.max(r, g, b) < 96 && Math.max(r, g, b) - Math.min(r, g, b) < 44) dark++
    }
    if (clear > SIDE * SIDE * 0.12 && solid && dark / solid > 0.72)
      image.style.setProperty('filter', 'invert(1) hue-rotate(180deg)', 'important')
  } catch {}
}
