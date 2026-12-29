import { fieldAt, makeNoise, MAX_FIRES, NOISE_SIZE, type Fire } from '@/lib/bill/fire'
import { ACTS, type Poster } from '@/lib/bill/posters'
import { drawPoster, dripMap, type Sheet } from './drawPoster'
import { FIELD, SPARK, SPARK_VERTEX, VERTEX, WALL } from './shaders'

const MAX_SPARKS = 160
const DRIP_WIDTH = 480
/** The blank black sheet over the first poster, burnt off as the page opens. */
export const COVER = -1

type Print = { print: WebGLTexture; drip: WebGLTexture }
type Spark = { x: number; y: number; vx: number; vy: number; size: number; life: number; span: number }
export type Frame = {
  time: number
  dt: number
  index: number
  scroll: number
  fires: Fire[]
  ages: (index: number) => number
  pointer: [number, number, number]
  calm: boolean
}

/** Draws the wall of posters. Returns null where the browser has no WebGL 2. */
export function createWall(canvas: HTMLCanvasElement, posters: Poster[], fonts: Parameters<typeof drawPoster>[4]) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  // Asking for these switches on the smoother texture the fire is worked out in.
  void (gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))

  const wall = program(gl, VERTEX, WALL)
  const field = program(gl, VERTEX, FIELD)
  const spark = program(gl, SPARK_VERTEX, SPARK)

  const quad = gl.createVertexArray()
  gl.bindVertexArray(quad)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  for (const p of [wall, field]) {
    const at = gl.getAttribLocation(p.id, 'corner')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  }
  const dots = gl.createVertexArray()
  const dotBuffer = gl.createBuffer()
  const dotData = new Float32Array(MAX_SPARKS * 4)
  gl.bindVertexArray(dots)
  gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, dotData.byteLength, gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(gl.getAttribLocation(spark.id, 'spark'))
  gl.vertexAttribPointer(gl.getAttribLocation(spark.id, 'spark'), 4, gl.FLOAT, false, 0, 0)

  const noise = makeNoise()
  const noiseTexture = texture(gl, gl.REPEAT)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NOISE_SIZE, NOISE_SIZE, 0, gl.RED, gl.UNSIGNED_BYTE, noise)

  const fieldTexture = texture(gl, gl.CLAMP_TO_EDGE)
  const fieldTarget = gl.createFramebuffer()
  const blank: Print = { print: texture(gl, gl.CLAMP_TO_EDGE), drip: texture(gl, gl.CLAMP_TO_EDGE) }
  for (const t of [blank.print, blank.drip]) {
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  }

  const prints = new Map<number, Print>()
  const sparks: Spark[] = []
  const page = document.createElement('canvas')
  const thumb = document.createElement('canvas')
  let sheet: Sheet = { width: 1, height: 1, top: 0, bottom: 0 }
  let size: [number, number] = [1, 1]
  let fieldSize: [number, number] = [1, 1]
  let density = 1

  function dropPrints() {
    prints.forEach((p) => {
      gl!.deleteTexture(p.print)
      if (p.drip !== blank.drip) gl!.deleteTexture(p.drip)
    })
    prints.clear()
  }

  /** Prints a poster if it isn't already, so the next one is ready before it's needed. */
  function prepare(index: number): Print {
    const poster = posters[index]
    if (!poster || !gl) return blank
    const ready = prints.get(index)
    if (ready) return ready
    drawPoster(page, poster, sheet, density, fonts)
    const print = texture(gl, gl.CLAMP_TO_EDGE, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, page)
    gl.generateMipmap(gl.TEXTURE_2D)
    let drip = blank.drip
    if (poster.act === 'melt') {
      thumb.width = DRIP_WIDTH
      thumb.height = Math.round((DRIP_WIDTH * sheet.height) / sheet.width)
      const c = thumb.getContext('2d', { willReadFrequently: true })!
      c.drawImage(page, 0, 0, thumb.width, thumb.height)
      const map = dripMap(c.getImageData(0, 0, thumb.width, thumb.height).data, thumb.width, thumb.height)
      drip = texture(gl, gl.CLAMP_TO_EDGE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, thumb.width, thumb.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, map)
    }
    const made = { print, drip }
    prints.set(index, made)
    return made
  }

  function resize(next: Sheet, dpr: number) {
    sheet = next
    density = dpr
    const short = Math.min(sheet.width, sheet.height)
    size = [sheet.width / short, sheet.height / short]
    canvas.width = Math.round(sheet.width * dpr)
    canvas.height = Math.round(sheet.height * dpr)
    fieldSize = [Math.round(size[0] * 220), Math.round(size[1] * 220)]
    gl!.bindTexture(gl!.TEXTURE_2D, fieldTexture)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA16F, fieldSize[0], fieldSize[1], 0, gl!.RGBA, gl!.HALF_FLOAT, null)
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fieldTarget)
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, fieldTexture, 0)
    if (gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) !== gl!.FRAMEBUFFER_COMPLETE) {
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, fieldSize[0], fieldSize[1], 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null)
    }
    dropPrints()
  }

  function moveSparks(f: Frame, burning: boolean) {
    if (burning) {
      // Throw a few darts at the sheet and light a spark wherever one lands on the burning edge.
      for (let i = 0; i < 46 && sparks.length < MAX_SPARKS; i++) {
        const x = Math.random() * size[0]
        const y = Math.random() * size[1]
        if (Math.abs(fieldAt(x, y, size[1], f.scroll, f.fires, noise)) > 0.03) continue
        const span = 0.7 + Math.random() * 1.7
        sparks.push({ x, y, vx: (Math.random() - 0.5) * 0.12, vy: -0.12 - Math.random() * 0.38, size: 4 + Math.random() ** 3 * 13, life: span, span })
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life -= f.dt
      if (s.life <= 0) {
        sparks.splice(i, 1)
        continue
      }
      s.vx += Math.sin(s.y * 11 + f.time * 2.4 + s.span * 9) * 0.55 * f.dt
      s.x += s.vx * f.dt
      s.y += s.vy * f.dt
    }
  }

  function render(f: Frame) {
    if (!gl || gl.isContextLost()) return
    const burning = !f.calm && (f.scroll > 0 || f.fires.length > 0)
    const top = f.index === COVER ? blank : prepare(f.index)
    const under = burning || f.scroll > 0 ? prepare(f.index + 1) : blank
    moveSparks(f, burning)

    gl.disable(gl.BLEND)
    gl.bindVertexArray(quad)
    if (burning) {
      gl.useProgram(field.id)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fieldTarget)
      gl.viewport(0, 0, fieldSize[0], fieldSize[1])
      bind(gl, field, { noise: noiseTexture })
      gl.uniform2f(field.at('size'), ...size)
      gl.uniform1f(field.at('scroll'), f.scroll)
      const fires = new Float32Array(MAX_FIRES * 3)
      f.fires.forEach((fire, i) => fires.set([fire.x, fire.y, fire.r], i * 3))
      gl.uniform3fv(field.at('fires[0]'), fires)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.useProgram(wall.id)
    bind(gl, wall, { noise: noiseTexture, field: fieldTexture, printA: top.print, printB: under.print, dripA: top.drip, dripB: under.drip })
    gl.uniform1i(wall.at('actA'), f.index === COVER ? 9 : ACTS[posters[f.index].act])
    gl.uniform1i(wall.at('actB'), posters[f.index + 1] ? ACTS[posters[f.index + 1].act] : 9)
    gl.uniform2f(wall.at('size'), ...size)
    gl.uniform1f(wall.at('time'), f.time)
    gl.uniform1f(wall.at('ageA'), f.ages(f.index))
    gl.uniform1f(wall.at('ageB'), f.ages(f.index + 1))
    gl.uniform1f(wall.at('burning'), burning ? 1 : 0)
    gl.uniform1f(wall.at('fade'), f.scroll)
    gl.uniform1f(wall.at('calm'), f.calm ? 1 : 0)
    gl.uniform3f(wall.at('pointer'), ...f.pointer)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    if (!f.calm && sparks.length) {
      sparks.forEach((s, i) => dotData.set([s.x, s.y, s.size, s.life / s.span], i * 4))
      gl.useProgram(spark.id)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE)
      gl.bindVertexArray(dots)
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, dotData)
      gl.uniform2f(spark.at('size'), ...size)
      gl.uniform1f(spark.at('dot_'), canvas.width / sheet.width)
      gl.drawArrays(gl.POINTS, 0, sparks.length)
    }
  }

  return {
    render,
    resize,
    prepare,
    size: () => size,
    destroy: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}

type Program = { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const id = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(id, s)
  }
  gl.bindAttribLocation(id, 0, vertex === SPARK_VERTEX ? 'spark' : 'corner')
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
    const why = gl.getAttachedShaders(id)?.map((s) => gl.getShaderInfoLog(s)).join('\n')
    throw new Error(`Poster shader failed: ${why || gl.getProgramInfoLog(id)}`)
  }
  const known = new Map<string, WebGLUniformLocation | null>()
  return {
    id,
    at: (name) => {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(id, name))
      return known.get(name)!
    },
  }
}

function texture(gl: WebGL2RenderingContext, wrap: number, mips = false) {
  const t = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, t)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  return t
}

function bind(gl: WebGL2RenderingContext, p: Program, textures: Record<string, WebGLTexture>) {
  Object.entries(textures).forEach(([name, t], i) => {
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.uniform1i(p.at(name), i)
  })
  gl.activeTexture(gl.TEXTURE0)
}
