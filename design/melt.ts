import sky from './sky.webp'

/**
 * The sky melts in and out of whatever lies below it. It doesn't come from one spot: its own light says when it is
 * the turn of a place, the brightest ones first. What lies there goes out of focus just before, so the blur follows
 * the same map. It goes the way it came: where it was first, it also leaves first.
 */

/** So many steps of the map have a blur of their own. They add up, so the brightest places get the most. */
export const BLURS = 6
/** How much every step adds, in pixels. */
const RADIUS = 9
/** How wide the soft front is, and how much longer the blur takes than half of that. Both as a part of the map. */
const SOFT = 1.6
const AHEAD = 0.12
/** Where the front stands at first and at last. Before and after that nobody could see it move. */
const [FIRST, LAST] = [0.16 * SOFT, 1 + 0.7 * SOFT]
/** The sky is drawn a little bigger than the window, like in welcome.css. */
const ZOOM = 1.14
const [WIDE, TALL] = [192, 96]

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (from: number, to: number, x: number) => {
  const at = clamp((x - from) / (to - from))
  return at * at * (3 - 2 * at)
}

const VERTEX = `#version 300 es
in vec2 spot; out vec2 at;
void main() { at = vec2(spot.x, 1. - spot.y); gl_Position = vec4(spot * 2. - 1., 0., 1.); }`

/** Where it only begins it is pale light, and gets its deep color from there. So it never looks gray. */
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D sky, map; uniform float front, goes; in vec2 at; out vec4 color;
void main() {
  float turn = abs(goes - texture(map, at).r);
  float there = smoothstep(turn, turn + ${SOFT}, front);
  vec3 deep = texture(sky, (at - .5) / ${ZOOM} + .5).rgb;
  vec3 light = mix(vec3(.72, .86, 1.), deep, smoothstep(.1, .85, there));
  float solid = smoothstep(0., .75, there);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
  color = vec4(clamp(light + grain / 255., 0., 1.) * solid, solid);
}`

/** When it is the turn of every place, from 0 to 1. */
function mapOf(image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE
  canvas.height = TALL
  const it = canvas.getContext('2d', { willReadFrequently: true })!
  const edge = (1 - 1 / ZOOM) / 2
  const { naturalWidth: w, naturalHeight: h } = image
  it.drawImage(image, w * edge, h * edge, w / ZOOM, h / ZOOM, 0, 0, WIDE, TALL)
  const { data } = it.getImageData(0, 0, WIDE, TALL)
  const map = new Float32Array(WIDE * TALL)
  for (let n = 0; n < map.length; n++) {
    const [x, y] = [(n % WIDE) / WIDE, Math.floor(n / WIDE) / TALL]
    const light = (data[n * 4]! * 0.3 + data[n * 4 + 1]! * 0.59 + data[n * 4 + 2]! * 0.11) / 255
    // The dark part is all one color. There it goes on like a wave, away from the light in the corner.
    const wave = (1 - x + y) / 2 + 0.07 * Math.sin(x * 7 + y * 4) + 0.05 * Math.sin(y * 9 - x * 5)
    map[n] = 0.5 * (1 - light) + 0.5 * wave
  }
  // Every moment gets the same share of the window. Otherwise the big dark part would come all at once.
  const order = Array.from(map.keys()).sort((a, b) => map[a]! - map[b]!)
  order.forEach((place, n) => (map[place] = n / (order.length - 1)))
  return spread(map)
}

/** Makes the map itself soft, so the edges in the sky don't show up as edges of the front. */
function spread(map: Float32Array) {
  let now = map
  for (const [step, size, far] of [
    [1, WIDE, 9],
    [WIDE, TALL, 9],
    [1, WIDE, 9],
    [WIDE, TALL, 9],
  ] as const) {
    const from = now
    now = from.map((_, n) => {
      const at = step === 1 ? n % WIDE : Math.floor(n / WIDE)
      let sum = 0
      for (let by = -far; by <= far; by++)
        sum += from[n + (Math.min(size - 1, Math.max(0, at + by)) - at) * step]!
      return sum / (2 * far + 1)
    })
  }
  const [low, high] = [Math.min(...now), Math.max(...now)]
  return now.map((one) => (one - low) / (high - low))
}

/** All places whose turn it is before this step, with a soft edge to the next one. */
function maskOf(map: Float32Array, step: number) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE
  canvas.height = TALL
  const it = canvas.getContext('2d')!
  const image = it.createImageData(WIDE, TALL)
  for (let n = 0; n < map.length; n++)
    image.data[n * 4 + 3] = 255 * (1 - smooth((step - 1) / BLURS, step / BLURS, map[n]!))
  it.putImageData(image, 0, 0)
  return `url(${canvas.toDataURL()})`
}

/** Draws one moment of it. Without a graphics card the sky simply fades. */
function painter(canvas: HTMLCanvasElement, image: HTMLImageElement, map: Float32Array) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
  const program = gl?.createProgram()
  if (!gl || !program) return undefined
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(kind)!
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  const spot = gl.getAttribLocation(program, 'spot')
  gl.enableVertexAttribArray(spot)
  gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0)
  const texture = (unit: number, name: string, fill: () => void) => {
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    fill()
    for (const way of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, way, gl.LINEAR)
    for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, way, gl.CLAMP_TO_EDGE)
    gl.uniform1i(gl.getUniformLocation(program, name), unit)
  }
  texture(0, 'sky', () =>
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image),
  )
  texture(1, 'map', () =>
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, WIDE, TALL, 0, gl.RED, gl.FLOAT, map),
  )
  const front = gl.getUniformLocation(program, 'front')
  const goes = gl.getUniformLocation(program, 'goes')
  return (at: number, leaves: boolean) => {
    // It is soft everywhere, so nobody misses the pixels of a sharper screen.
    const { clientWidth: w, clientHeight: h } = canvas
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
      gl.viewport(0, 0, w, h)
    }
    gl.uniform1f(front, at)
    gl.uniform1f(goes, leaves ? 1 : 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

/** Sets off gently, but not so gently that nothing seems to happen, and stops just like that. */
const along = (part: number) => 0.45 * part + 0.55 * (0.5 - Math.cos(part * Math.PI) / 2)

export type Melt = ReturnType<typeof melt>

export function melt(canvas: HTMLCanvasElement, blurs: HTMLElement) {
  const layers = Array.from(blurs.children) as HTMLElement[]
  let paint: ReturnType<typeof painter>
  let at = 0
  /** On its way out the map counts from the other end, so the first places are the first again. */
  let leaves = false
  let masks: { comes: string[]; goes: string[] } | undefined
  const turn = (out: boolean) => {
    leaves = out
    const now = masks?.[out ? 'goes' : 'comes']
    if (now) layers.forEach((layer, n) => (layer.style.maskImage = now[n]!))
  }
  let frame = 0
  let stop: (() => void) | undefined

  /** From 0, nothing of it, to 1, nothing else. */
  const set = (part: number) => {
    at = part
    if (part <= 0 && leaves) turn(false)
    const time = part * LAST
    canvas.style.opacity = paint ? '1' : String(part)
    paint?.(part <= 0 ? 0 : part >= 1 ? 1 + SOFT : FIRST + part * (LAST - FIRST), leaves)
    // Below a whole sky nobody sees them.
    blurs.style.visibility = part > 0 && part < 1 ? 'visible' : 'hidden'
    layers.forEach((layer, n) => {
      const radius = RADIUS * smooth(n / BLURS, n / BLURS + AHEAD + SOFT / 2, time)
      layer.style.backdropFilter = `blur(${radius.toFixed(2)}px)`
    })
  }

  const image = new Image()
  image.src = sky
  void image.decode().then(
    () => {
      const map = mapOf(image)
      const back = map.map((one) => 1 - one)
      masks = {
        comes: layers.map((_, n) => maskOf(map, n + 1)),
        goes: layers.map((_, n) => maskOf(back, n + 1)),
      }
      turn(leaves)
      paint = painter(canvas, image, map)
      if (!paint) canvas.className = 'clouds'
      set(at)
    },
    () => {},
  )

  /** Goes on from where it is. What was on its way before ends there. */
  const to = (goal: number, duration: number) => {
    stop?.()
    // Halfway it can't turn around without a jump, so it only does when it is whole.
    if (goal < at && at >= 1) turn(true)
    return new Promise<void>((done) => {
      const from = at
      let start: number | undefined
      stop = () => {
        cancelAnimationFrame(frame)
        stop = undefined
        done()
      }
      const step = (now: number) => {
        start ??= now
        const part = clamp((now - start) / duration)
        set(from + (goal - from) * along(part))
        if (part < 1) frame = requestAnimationFrame(step)
        else stop?.()
      }
      frame = requestAnimationFrame(step)
    })
  }
  return { set, to, stop: () => stop?.() }
}
