import { useEffect, useRef } from 'react'
import type { IconName } from './icons.tsx'
import { still } from './motion.tsx'
import { SOLID } from './solid.ts'

const WIDE = 460
const HIGH = 240
const GAP = 5
const COLS = WIDE / GAP
const ROWS = HIGH / GAP
const MAP = 36
const SHAPE = 27
const MAIL = 17
const TALL = 0.72
const FLY = 1500
const EVERY = 4600
const LEVELS = 8

type Flight = { x: number; y: number; from: number; bend: number }
type Hit = { x: number; y: number; at: number }

const maps = new Map<string, Promise<Float32Array>>()

function mapOf(icon: IconName) {
  const known = maps.get(icon)
  if (known) return known
  const made = (async () => {
    const side = MAP * 4
    const image = new Image()
    image.src = `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 24 24">${SOLID[icon]}</svg>`,
    )}`
    await image.decode()
    const canvas = new OffscreenCanvas(side, side)
    const pen = canvas.getContext('2d', { willReadFrequently: true })
    const out = new Float32Array(MAP * MAP)
    if (!pen) return out
    pen.drawImage(image, 0, 0)
    const { data } = pen.getImageData(0, 0, side, side)
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++)
        out[(y >> 2) * MAP + (x >> 2)]! += (data[(y * side + x) * 4 + 3] ?? 0) / 4080
    return out
  })()
  maps.set(icon, made)
  return made
}

function sample(map: Float32Array, u: number, v: number) {
  const x = u * MAP - 0.5
  const y = v * MAP - 0.5
  if (x < 0 || y < 0 || x >= MAP - 1 || y >= MAP - 1) return 0
  const left = Math.floor(x)
  const top = Math.floor(y)
  const a = x - left
  const b = y - top
  const at = (i: number, j: number) => map[j * MAP + i] ?? 0
  return (
    (at(left, top) * (1 - a) + at(left + 1, top) * a) * (1 - b) +
    (at(left, top + 1) * (1 - a) + at(left + 1, top + 1) * a) * b
  )
}

function letter(u: number, v: number) {
  const x = Math.abs(u - 0.5) * 2
  const y = (v - 0.5) / TALL + 0.5
  if (x > 1 || y < 0 || y > 1) return 0
  if (x > 0.9 && (y < 0.07 || y > 0.93)) return 0.35
  return clamp((Math.abs(y - (0.62 - x * 0.62)) - 0.075) * 16)
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const clamp = (value: number) => Math.max(0, Math.min(1, value))

function spread(map: Float32Array) {
  const out = new Float32Array(COLS * ROWS)
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++)
      out[row * COLS + col] = sample(
        map,
        (col + 0.5 - COLS / 2) / SHAPE + 0.5,
        (row + 0.5 - ROWS / 2) / SHAPE + 0.5,
      )
  return out
}

export function Dots({ icon }: { icon: IconName }) {
  const box = useRef<HTMLCanvasElement>(null)
  const change = useRef<(icon: IconName) => void>(() => {})

  useEffect(() => {
    const canvas = box.current
    const pen = canvas?.getContext('2d')
    if (!canvas || !pen) return
    const scale = Math.min(3, devicePixelRatio || 1)
    canvas.width = WIDE * scale
    canvas.height = HIGH * scale

    const phase = Float32Array.from({ length: COLS * ROWS }, () => Math.random() * 6.283)
    const glow = new Float32Array(COLS * ROWS)
    const shape = new Float32Array(COLS * ROWS)
    let from = new Float32Array(COLS * ROWS)
    let goal = new Float32Array(COLS * ROWS)
    let turned = 0
    let flights: Flight[] = []
    let hits: Hit[] = []
    let next = 0
    let side = 1
    let last = 0
    let frame = 0
    let live = true
    const mouse = { x: 0, y: 0, on: 0, want: 0 }
    const colors = { ink: '', dim: '', blue: '' }
    const dark = matchMedia('(prefers-color-scheme: dark)')

    const dye = () => {
      const style = getComputedStyle(canvas)
      colors.ink = style.getPropertyValue('--text')
      colors.dim = style.getPropertyValue('--faint')
      colors.blue = style.getPropertyValue('--blue')
      if (still()) draw(performance.now())
    }

    const draw = (now: number) => {
      const calm = still()
      const passed = Math.min(50, now - last)
      last = now
      mouse.on += (mouse.want - mouse.on) * Math.min(1, passed / 90)
      const fade = 0.5 ** (passed / 90)
      flights = flights.filter((one) => {
        const u = (now - one.from) / FLY
        if (u < 1) return true
        hits.push({ x: WIDE / 2, y: HIGH / 2, at: now })
        return false
      })
      hits = hits.filter((one) => now - one.at < 1500)
      const mails = flights.map((one) => {
        const u = ease(clamp((now - one.from) / FLY))
        return {
          x: one.x + (WIDE / 2 - one.x) * u,
          y: one.y + (HIGH / 2 - one.y) * u - Math.sin(Math.PI * u) * one.bend,
          size: MAIL * GAP * (1 - 0.5 * u ** 4),
        }
      })
      const paths = new Map<string, Path2D>()
      const dot = (color: string, alpha: number, x: number, y: number, radius: number) => {
        const level = Math.round(clamp(alpha) * LEVELS)
        if (!level || radius < 0.2) return
        const key = `${color} ${level}`
        let path = paths.get(key)
        if (!path) paths.set(key, (path = new Path2D()))
        path.moveTo(x + radius, y)
        path.arc(x, y, radius, 0, 6.2832)
      }
      for (let row = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++) {
          const index = row * COLS + col
          const x = (col + 0.5) * GAP
          const y = (row + 0.5) * GAP
          const away = Math.hypot(x - WIDE / 2, y - HIGH / 2)
          const grown = calm ? 1 : ease(clamp((now - turned - away * 2.4) / 380))
          const full = (from[index] ?? 0) + ((goal[index] ?? 0) - (from[index] ?? 0)) * grown
          shape[index] = full
          let lit = (glow[index] ?? 0) * fade
          for (const one of mails) {
            const u = (x - one.x) / one.size + 0.5
            const v = (y - one.y) / one.size + 0.5
            if (Math.abs(u - 0.5) <= 0.5 && Math.abs(v - 0.5) <= TALL / 2) lit = letter(u, v)
          }
          glow[index] = lit
          let ring = calm ? 0 : Math.sin(Math.PI * clamp((now - turned - away * 2.4) / 380)) * 0.5
          let px = x
          let py = y
          for (const one of hits) {
            const age = now - one.at
            const d = Math.hypot(x - one.x, y - one.y) || 1
            const wave = Math.exp(-(((d - age * 0.24) / 15) ** 2)) * (1 - age / 1500)
            ring += wave
            px += ((x - one.x) / d) * wave * 3
            py += ((y - one.y) / d) * wave * 3
          }
          if (mouse.on > 0.01) {
            const d = Math.hypot(x - mouse.x, y - mouse.y) || 1
            const near = Math.max(0, 1 - d / 58) ** 2 * mouse.on
            px += ((x - mouse.x) / d) * near * 13
            py += ((y - mouse.y) / d) * near * 13
          }
          const shimmer = calm
            ? 0.92
            : 0.86 + 0.14 * Math.sin(col * 0.34 + row * 0.2 - now * 0.0021)
          const edge = clamp(1 - Math.hypot((x - WIDE / 2) / 232, (y - HIGH / 2) / 124) ** 2.4)
          if (full > 0.04)
            dot(
              'ink',
              0.25 + full * 0.75 * shimmer,
              px,
              py,
              0.55 + full * 1.65 * shimmer + ring * 0.5,
            )
          else {
            const spark = calm ? 0 : Math.max(0, Math.sin(now * 0.0011 + (phase[index] ?? 0))) ** 14
            dot('dim', edge * (0.3 + spark * 0.6), px, py, 0.62 + spark * 0.4 + ring * 0.9)
          }
          const blue = Math.max(lit, Math.min(1, ring * 1.2) * edge * (full > 0.04 ? 0.9 : 0.75))
          if (blue > 0.08)
            dot('blue', blue, px, py, 0.6 + Math.max(lit * 1.7, blue * 1.3 * (0.4 + full)))
        }
      pen.setTransform(scale, 0, 0, scale, 0, 0)
      pen.clearRect(0, 0, WIDE, HIGH)
      for (const color of ['dim', 'ink', 'blue'] as const)
        for (let level = 1; level <= LEVELS; level++) {
          const path = paths.get(`${color} ${level}`)
          if (!path) continue
          pen.globalAlpha = level / LEVELS
          pen.fillStyle = colors[color]
          pen.fill(path)
        }
      pen.globalAlpha = 1
    }

    const send = (x: number, y: number, bend = 34) =>
      flights.push({ x, y, bend, from: performance.now() })

    const tick = (now: number) => {
      if (!live) return
      frame = requestAnimationFrame(tick)
      if (document.hidden) return
      if (now > next) {
        if (next) send(side > 0 ? 34 : WIDE - 34, HIGH * (0.62 + Math.random() * 0.2))
        side = -side
        next = now + (next ? EVERY : 900)
      }
      draw(now)
    }

    const place = (event: PointerEvent) => {
      const at = canvas.getBoundingClientRect()
      mouse.x = event.clientX - at.left
      mouse.y = event.clientY - at.top
    }
    const move = (event: PointerEvent) => {
      place(event)
      mouse.want = 1
    }
    const out = () => (mouse.want = 0)
    const press = (event: PointerEvent) => {
      if (still()) return
      place(event)
      hits.push({ x: mouse.x, y: mouse.y, at: performance.now() })
      send(mouse.x, mouse.y, 20)
    }

    change.current = (name) => {
      void mapOf(name).then((map) => {
        if (!live) return
        from = shape.slice()
        goal = spread(map)
        turned = performance.now()
        if (still()) draw(turned)
      })
    }
    dye()
    dark.addEventListener('change', dye)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerleave', out)
    canvas.addEventListener('pointerdown', press)
    if (!still() || document.hidden) frame = requestAnimationFrame(tick)
    return () => {
      live = false
      cancelAnimationFrame(frame)
      dark.removeEventListener('change', dye)
    }
  }, [])

  useEffect(() => change.current(icon), [icon])

  return <canvas ref={box} className="dots" aria-hidden />
}
