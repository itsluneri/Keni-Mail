import { useEffect, useRef } from 'react'
import type { IconName } from '../src/web/icons.tsx'
import { SOLID } from '../src/web/solid.ts'
import { still } from './motion.ts'
import { useDark } from './theme.ts'

const GAP = 5
const [WIDE, HIGH] = [460, 240]
const [COLS, ROWS] = [WIDE / GAP, HIGH / GAP]
/** The sign is so many dots wide. */
const SHAPE = 27
/** How long a ring runs after a click. */
const RUNS = 1500

/** How much of the sign lies on every dot. */
async function shapeOf(icon: IconName) {
  const image = new Image()
  const side = SHAPE * 4
  image.src = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 24 24">${SOLID[icon]}</svg>`,
  )}`
  await image.decode()
  const out = new Float32Array(COLS * ROWS)
  const look = new OffscreenCanvas(COLS * 4, ROWS * 4).getContext('2d')
  if (!look) return out
  look.drawImage(image, (COLS * 4 - side) / 2, (ROWS * 4 - side) / 2)
  const { data } = look.getImageData(0, 0, COLS * 4, ROWS * 4)
  for (let y = 0; y < ROWS * 4; y++)
    for (let x = 0; x < COLS * 4; x++)
      out[(y >> 2) * COLS + (x >> 2)]! += data[(y * COLS * 4 + x) * 4 + 3]! / 4080
  return out
}

/** The sign of an empty mailbox, made of dots. They stand still until somebody comes: then they make room for the
    mouse, and a click sends a ring through them. As soon as all is quiet nothing is drawn any more. */
export function Dots({ icon }: { icon: IconName }) {
  const box = useRef<HTMLCanvasElement>(null)
  const dark = useDark()
  useEffect(() => {
    const canvas = box.current!
    const pen = canvas.getContext('2d')!
    const scale = Math.min(3, devicePixelRatio || 1)
    canvas.width = WIDE * scale
    canvas.height = HIGH * scale
    // A color can have a light and a dark side. Only as the color of something it turns into one of them.
    const colors = ['--faint', '--text', '--blue'].map((name) => {
      canvas.style.color = `var(${name})`
      return getComputedStyle(canvas).color
    })
    const mouse = { x: 0, y: 0, near: 0, there: false }
    let shape: Float32Array | undefined
    let rings: { x: number; y: number; at: number }[] = []
    let frame = 0
    let last = 0

    const draw = (now: number) => {
      // Dots that look the same are drawn in one go, that is a lot faster.
      const paths = new Map<string, Path2D>()
      const dot = (color: 0 | 1 | 2, seen: number, x: number, y: number, r: number) => {
        const level = Math.round(Math.min(1, seen) * 12)
        if (level < 1) return
        const key = `${color} ${level}`
        let path = paths.get(key)
        if (!path) paths.set(key, (path = new Path2D()))
        path.moveTo(x + r, y)
        path.arc(x, y, r, 0, 7)
      }
      for (let row = 0; row < ROWS; row++)
        for (let col = 0; col < COLS; col++) {
          const [x, y] = [(col + 0.5) * GAP, (row + 0.5) * GAP]
          let [px, py, ring] = [x, y, 0]
          for (const one of rings) {
            const age = now - one.at
            const far = Math.hypot(x - one.x, y - one.y) || 1
            const wave = Math.exp(-(((far - age * 0.24) / 15) ** 2)) * (1 - age / RUNS)
            ring += wave
            px += ((x - one.x) / far) * wave * 3
            py += ((y - one.y) / far) * wave * 3
          }
          if (mouse.near > 0.01) {
            const far = Math.hypot(x - mouse.x, y - mouse.y) || 1
            const by = Math.max(0, 1 - far / 58) ** 2 * mouse.near * 13
            px += ((x - mouse.x) / far) * by
            py += ((y - mouse.y) / far) * by
          }
          const on = shape![row * COLS + col]!
          const edge = Math.max(
            0,
            1 - Math.hypot((x - WIDE / 2) / (WIDE / 2 + 2), (y - HIGH / 2) / (HIGH / 2 + 4)) ** 2.4,
          )
          if (on > 0.04) dot(1, 0.25 + on * 0.69, px, py, 0.55 + on * 1.52 + ring * 0.5)
          else dot(0, edge * 0.3, px, py, 0.62 + ring * 0.9)
          const blue = Math.min(1, ring * 1.2) * edge * (on > 0.04 ? 0.9 : 0.75)
          if (blue > 0.08) dot(2, blue, px, py, 0.6 + blue * 1.3 * (0.4 + on))
        }
      pen.setTransform(scale, 0, 0, scale, 0, 0)
      pen.clearRect(0, 0, WIDE, HIGH)
      for (const color of [0, 1, 2] as const)
        for (let level = 1; level <= 12; level++) {
          const path = paths.get(`${color} ${level}`)
          if (!path) continue
          pen.globalAlpha = level / 12
          pen.fillStyle = colors[color]!
          pen.fill(path)
        }
    }

    const tick = (now: number) => {
      const goal = mouse.there ? 1 : 0
      mouse.near += (goal - mouse.near) * Math.min(1, Math.min(50, now - last) / 90)
      if (Math.abs(goal - mouse.near) < 0.01) mouse.near = goal
      last = now
      rings = rings.filter(({ at }) => now - at < RUNS)
      draw(now)
      frame = rings.length || mouse.near !== goal ? requestAnimationFrame(tick) : 0
    }
    const wake = () => {
      if (frame || !shape) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
    const place = (e: PointerEvent) => {
      const { left, top } = canvas.getBoundingClientRect()
      mouse.x = e.clientX - left
      mouse.y = e.clientY - top
    }
    const move = (e: PointerEvent) => {
      if (still()) return
      place(e)
      mouse.there = true
      wake()
    }
    const out = () => {
      mouse.there = false
      wake()
    }
    const press = (e: PointerEvent) => {
      if (still()) return
      place(e)
      rings.push({ x: mouse.x, y: mouse.y, at: performance.now() })
      wake()
    }
    let live = true
    void shapeOf(icon).then((it) => {
      if (!live) return
      shape = it
      draw(performance.now())
    })
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerleave', out)
    canvas.addEventListener('pointerdown', press)
    return () => {
      live = false
      cancelAnimationFrame(frame)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', out)
      canvas.removeEventListener('pointerdown', press)
    }
  }, [icon, dark])
  return <canvas ref={box} style={{ width: WIDE, height: HIGH }} aria-hidden />
}
