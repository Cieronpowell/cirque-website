import type { Figure } from '@/lib/ring/figure'
import type { Light } from '@/lib/ring/score'
import type { Beat } from './conductor'
import { BULB_FRAG, BULB_VERT, GRAIN_FRAG, GRAIN_VERT, MOVE, NOTHING, ROOM_FRAG, ROOM_VERT } from './shaders'

/** Where the plate should be and what it should show. Lengths are css pixels from the top left. */
export type Scene = {
  figure: Figure
  light: Light
  x: number
  y: number
  radius: number
  /** 0 looks straight down; 1.2 is nearly side on. */
  tilt: number
  /** Up to two lines spelled out in sand, split by "|". */
  text: string
  /** 1 turns the house lights up: dark sand on paper. */
  house: number
  /** 0 to 1; lower fades the sand back behind words. */
  dim: number
}

const BULBS = 64
const TEXT_SHARE = 0.46

function program(gl: WebGL2RenderingContext, vert: string, frag: string, feedback?: string) {
  const p = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
    gl.attachShader(p, s)
  }
  if (feedback) gl.transformFeedbackVaryings(p, [feedback], gl.INTERLEAVED_ATTRIBS)
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program')
  const found = new Map<string, WebGLUniformLocation | null>()
  return {
    p,
    at: (name: string) => {
      if (!found.has(name)) found.set(name, gl.getUniformLocation(p, name))
      return found.get(name)!
    },
  }
}

/** Points inside some lettering, in plate units, for the sand to fly to. */
export function letterPoints(text: string, font: string, count: number): Float32Array | null {
  const size = 640
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  const lines = text.split('|')
  // The longest line fills most of the plate; the others are set smaller, like a poster.
  const wide = lines.reduce((a, b) => (b.length > a.length ? b : a))
  const numeral = /^\d+$/.test(lines[0])
  const main = numeral ? lines[0] : wide
  const fit = (line: string, width: number, tallest: number) => {
    g.font = `100px ${font}`
    return Math.min(tallest, (100 * width) / g.measureText(line).width)
  }
  const mainSize = fit(main, size * (numeral ? 0.56 : 0.93), size * 0.5)
  const sizes = lines.map((l) => (l === main ? mainSize : fit(l, size * 0.4, mainSize * 0.42)))
  const caps = 0.74
  const gap = size * 0.035
  const total = sizes.reduce((sum, s) => sum + s * caps, gap * (lines.length - 1))
  let y = (size - total) / 2
  lines.forEach((l, i) => {
    y += sizes[i] * caps
    g.font = `${sizes[i]}px ${font}`
    g.fillText(l, size / 2, y)
    y += gap
  })
  const { data } = g.getImageData(0, 0, size, size)
  const inside: number[] = []
  for (let i = 0; i < size * size; i++) if (data[i * 4 + 3] > 140) inside.push(i)
  if (!inside.length) return null
  const out = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    const at = inside[Math.floor(Math.random() * inside.length)]
    out[i * 2] = (((at % size) + Math.random()) / size) * 2 - 1
    out[i * 2 + 1] = 1 - ((Math.floor(at / size) + Math.random()) / size) * 2
  }
  return out
}

/** Draws the room, the plate of sand and its rim of bulbs, and moves the sand on the graphics chip. */
export class Stage {
  private gl: WebGL2RenderingContext
  private move
  private grains
  private bulbs
  private room
  private vaos: { move: WebGLVertexArrayObject; draw: WebGLVertexArrayObject; feedback: WebGLTransformFeedback }[] = []
  private home: WebGLBuffer
  private bulbVao: WebGLVertexArrayObject
  private roomVao: WebGLVertexArrayObject
  private side = 0
  private drawn: number
  private slow = 0
  private view = { w: 1, h: 1, dpr: 1 }
  private from: Figure
  private to: Figure
  private morph = 1
  private now: Scene
  private text = ''
  private textAmount = 0
  private sweep = 0
  private burst = 0
  private pitch = 1
  /** The camera jumps in on a drop and nods with the kick. */
  private push = 1
  private seenKick = 99
  private seenDrop = 99
  private font: string
  finger = { x: 0, y: 0, power: 0 }

  constructor(
    private canvas: HTMLCanvasElement,
    private count: number,
    scene: Scene,
    font: string,
  ) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('No WebGL 2')
    this.gl = gl
    this.now = { ...scene }
    this.from = this.to = scene.figure
    this.drawn = count
    this.font = font
    this.move = program(gl, MOVE, NOTHING, 'vGrain')
    this.grains = program(gl, GRAIN_VERT, GRAIN_FRAG)
    this.bulbs = program(gl, BULB_VERT, BULB_FRAG)
    this.room = program(gl, ROOM_VERT, ROOM_FRAG)

    const buffer = (data: Float32Array, usage: number = gl.STATIC_DRAW) => {
      const b = gl.createBuffer()!
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, data, usage)
      return b
    }
    const wire = (p: WebGLProgram, name: string, b: WebGLBuffer, size: number) => {
      const loc = gl.getAttribLocation(p, name)
      if (loc < 0) return
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.enableVertexAttribArray(loc)
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0)
    }
    const start = new Float32Array(count * 4)
    const rand = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(Math.random())
      const t = Math.random() * Math.PI * 2
      start.set([r * Math.cos(t), r * Math.sin(t), 0, 0], i * 4)
      rand.set([Math.random(), Math.random()], i * 2)
    }
    const places = [buffer(start, gl.DYNAMIC_COPY), buffer(start, gl.DYNAMIC_COPY)]
    const rands = buffer(rand)
    this.home = buffer(new Float32Array(count * 2), gl.DYNAMIC_DRAW)
    for (const i of [0, 1]) {
      const move = gl.createVertexArray()!
      gl.bindVertexArray(move)
      wire(this.move.p, 'aGrain', places[i], 4)
      wire(this.move.p, 'aHome', this.home, 2)
      wire(this.move.p, 'aRand', rands, 2)
      const draw = gl.createVertexArray()!
      gl.bindVertexArray(draw)
      wire(this.grains.p, 'aGrain', places[1 - i], 4)
      wire(this.grains.p, 'aRand', rands, 2)
      const feedback = gl.createTransformFeedback()!
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, feedback)
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, places[1 - i])
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
      this.vaos.push({ move, draw, feedback })
    }
    this.bulbVao = gl.createVertexArray()!
    gl.bindVertexArray(this.bulbVao)
    wire(this.bulbs.p, 'aIndex', buffer(Float32Array.from({ length: BULBS }, (_, i) => i)), 1)
    this.roomVao = gl.createVertexArray()!
    gl.bindVertexArray(this.roomVao)
    wire(this.room.p, 'aCorner', buffer(new Float32Array([-1, -1, 3, -1, -1, 3])), 2)
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
    this.setText(scene.text)
  }

  private setText(text: string) {
    if (text === this.text) return
    this.text = text
    if (!text) return
    const points = letterPoints(text, this.font, this.count)
    if (!points) return void (this.text = '')
    const { gl } = this
    gl.bindBuffer(gl.ARRAY_BUFFER, this.home)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, points)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
  }

  resize(w: number, h: number, dpr: number) {
    this.view = { w, h, dpr }
    this.canvas.width = Math.round(w * dpr)
    this.canvas.height = Math.round(h * dpr)
  }

  /** Where a point on the screen falls on the plate. */
  toPlate(x: number, y: number) {
    return { x: (x - this.now.x) / this.now.radius, y: -(y - this.now.y) / this.now.radius / Math.max(0.3, Math.cos(this.now.tilt)) }
  }

  /** Runs the sand forward with nothing shaking it, for visitors who asked for no motion. */
  still(scene: Scene, beat: Beat) {
    this.now = { ...scene }
    this.push = this.pitch = 1
    this.setFigure(scene.figure)
    this.morph = 1
    this.setText(scene.text)
    this.textAmount = scene.text ? TEXT_SHARE : 0
    for (let i = 0; i < 110; i++) this.shake(1 / 40, beat.now + i / 40, 0, 0)
    this.draw({ ...beat, kick: 99, step: 0, open: 0.6 }, 0, false)
  }

  private setFigure(f: Figure) {
    if (f === this.to) return
    // Mid-morph, carry on from whichever figure is nearer.
    if (this.morph > 0.5) this.from = this.to
    this.to = f
    this.morph = 0
  }

  frame(scene: Scene, beat: Beat, dt: number) {
    const n = this.now
    const ease = (rate: number) => 1 - Math.exp(-rate * dt)
    const glide = ease(9)
    for (const key of ['x', 'y', 'radius'] as const) n[key] += (scene[key] - n[key]) * glide
    for (const key of ['tilt', 'house', 'dim'] as const) n[key] += (scene[key] - n[key]) * ease(3.2)
    n.light = n.light.map((v, i) => v + (scene.light[i] - v) * ease(4)) as unknown as Light
    this.setFigure(scene.figure)
    this.morph = Math.min(1, this.morph + dt * 1.6)
    if (scene.text) this.setText(scene.text)
    this.textAmount += ((scene.text ? TEXT_SHARE : 0) - this.textAmount) * ease(5)

    const kicked = beat.kick < this.seenKick - 0.001
    const dropped = beat.drop < this.seenDrop - 0.001
    this.seenKick = beat.kick
    this.seenDrop = beat.drop
    this.burst = dropped ? 1 : 0
    this.push = 1 + 0.42 * Math.exp(-beat.drop * 2.4) + 0.022 * beat.open * Math.exp(-beat.kick * 8)
    // A lower note makes bigger ripples, as it does on a real plate.
    this.pitch += (2 ** (beat.shift / 12) - this.pitch) * ease(5)
    const bass = Math.exp(-beat.bass * 5)
    const shake = (0.12 + 0.88 * bass + 0.5 * Math.exp(-beat.lead * 6)) * (0.15 + 0.85 * beat.open)
    this.sweep += dt * (0.35 + 0.5 * beat.open)
    this.shake(dt, beat.now, shake, kicked ? 0.35 + 0.65 * beat.open : 0)
    this.draw(beat, bass, true)

    // Phones that can't keep up get less sand, not fewer frames. 30 a second is fine: it's what an
    // iPhone in Low Power Mode allows, however fast the phone.
    this.slow = this.slow * 0.96 + (dt > 0.04 ? 0.04 : 0)
    if (this.slow > 0.6 && this.drawn > this.count * 0.35) {
      this.drawn = Math.floor(this.drawn * 0.75)
      this.slow = 0
    }
  }

  private figures(p: ReturnType<typeof program>) {
    const { gl, from: a, to: b } = this
    const m = this.morph
    gl.uniform1f(p.at('uFoldsA'), a.folds)
    gl.uniform1f(p.at('uFoldsB'), b.folds)
    gl.uniform4f(p.at('uFigA'), a.k1, a.k2, a.mix, a.turn)
    gl.uniform4f(p.at('uFigB'), b.k1, b.k2, b.mix, b.turn)
    gl.uniform1f(p.at('uMorph'), m * m * (3 - 2 * m))
    gl.uniform1f(p.at('uBend'), this.pitch * (1 + this.finger.power * 0.1))
  }

  private shake(dt: number, time: number, shake: number, kick: number) {
    const { gl, move } = this
    const v = this.vaos[this.side]
    gl.useProgram(move.p)
    this.figures(move)
    gl.uniform1f(move.at('uDt'), dt)
    gl.uniform1f(move.at('uTime'), time % 1000)
    gl.uniform1f(move.at('uShake'), shake)
    gl.uniform1f(move.at('uKick'), kick)
    gl.uniform1f(move.at('uPile'), 1)
    gl.uniform1f(move.at('uText'), this.textAmount)
    gl.uniform1f(move.at('uBurst'), this.burst * 1.9)
    gl.uniform3f(move.at('uFinger'), this.finger.x, this.finger.y, this.finger.power)
    gl.bindVertexArray(v.move)
    gl.enable(gl.RASTERIZER_DISCARD)
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, v.feedback)
    gl.beginTransformFeedback(gl.POINTS)
    gl.drawArrays(gl.POINTS, 0, this.drawn)
    gl.endTransformFeedback()
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null)
    gl.disable(gl.RASTERIZER_DISCARD)
    this.side = 1 - this.side
  }

  private draw(beat: Beat, bass: number, moving: boolean) {
    const { gl, view, now, room, grains, bulbs } = this
    const kickAge = Math.min(beat.kick, 9)
    const shared = (p: ReturnType<typeof program>) => {
      gl.useProgram(p.p)
      gl.uniform2f(p.at('uView'), view.w, view.h)
      gl.uniform2f(p.at('uCentre'), now.x, now.y)
      gl.uniform1f(p.at('uRadius'), now.radius * this.push)
      gl.uniform1f(p.at('uTilt'), now.tilt)
      gl.uniform1f(p.at('uDpr'), view.dpr)
      gl.uniform1f(p.at('uHouse'), now.house)
      gl.uniform1f(p.at('uDim'), now.dim)
      gl.uniform1f(p.at('uKickAge'), kickAge)
      gl.uniform3f(p.at('uLight'), ...(now.light as [number, number, number]))
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.disable(gl.BLEND)
    shared(room)
    gl.uniform1f(room.at('uTime'), moving ? beat.now % 1000 : 0)
    gl.uniform1f(room.at('uOpen'), beat.open)
    gl.uniform1f(room.at('uPulse'), Math.exp(-kickAge * 5))
    gl.uniform1f(room.at('uSweep'), this.sweep)
    gl.bindVertexArray(this.roomVao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    shared(bulbs)
    gl.uniform1f(bulbs.at('uStep'), beat.step)
    gl.uniform1f(bulbs.at('uOn'), moving ? 0.35 + 0.65 * beat.open : 0)
    gl.bindVertexArray(this.bulbVao)
    gl.drawArrays(gl.POINTS, 0, BULBS)

    shared(grains)
    this.figures(grains)
    gl.uniform1f(grains.at('uText'), this.textAmount)
    gl.uniform1f(grains.at('uLift'), moving ? 0.03 + 0.11 * bass : 0.05)
    gl.uniform1f(grains.at('uPhase'), moving ? beat.now * 11 : 1)
    gl.uniform1f(grains.at('uSize'), Math.min(2.3, Math.max(1.25, now.radius / 190)))
    // The last pass wrote the other side's grains.
    gl.bindVertexArray(this.vaos[1 - this.side].draw)
    gl.drawArrays(gl.POINTS, 0, this.drawn)
    gl.bindVertexArray(null)
  }

  destroy() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
