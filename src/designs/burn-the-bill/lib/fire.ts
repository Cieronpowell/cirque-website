/**
 * The shape of the fire. A sheet is burnt wherever `fieldAt` is below zero, and how far below or
 * above tells the shader what to draw: hole, ember, char or clean paper. The shader works the same
 * sum out on the graphics card; this copy tells the sparks where the edge is.
 *
 * Positions are measured in the sheet's shorter side, from its top left, so fires stay round and the
 * edge looks the same on any screen.
 */
export const NOISE_SIZE = 256
export const MAX_FIRES = 12
/** How far noise pushes the edge in and out, in the same units. */
export const ROUGHNESS = 0.34

/** Tileable cloudy noise, 0 to 255. The same bytes go to the shader as a texture. */
export function makeNoise(size = NOISE_SIZE, seed = 7) {
  let a = seed
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const sum = new Float32Array(size * size)
  let weight = 1
  for (let cells = 4; cells <= size / 2; cells *= 2) {
    const grid = Float32Array.from({ length: cells * cells }, rnd)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells
        const gy = (y / size) * cells
        const x0 = Math.floor(gx)
        const y0 = Math.floor(gy)
        const u = smooth(gx - x0)
        const v = smooth(gy - y0)
        const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)]
        const top = at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u
        const bottom = at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u
        sum[y * size + x] += (top * (1 - v) + bottom * v) * weight
      }
    }
    weight *= 0.55
  }
  let min = Infinity
  let max = -Infinity
  for (const n of sum) {
    min = Math.min(min, n)
    max = Math.max(max, n)
  }
  return Uint8Array.from(sum, (n) => Math.round(((n - min) / (max - min)) * 255))
}

const smooth = (t: number) => t * t * (3 - 2 * t)

export type Fire = { x: number; y: number; r: number }

/** How far a point is from being burnt. `scroll` is 0 to 1: the fire climbing from the bottom edge. */
export function fieldAt(x: number, y: number, height: number, scroll: number, fires: Fire[], noise: Uint8Array) {
  const n = noiseAt(noise, x * 0.55, y * 0.55) - 0.5
  let d = height - y - scroll * (height + ROUGHNESS * 1.6) + ROUGHNESS * 0.6
  if (scroll <= 0) d = 9
  for (const f of fires) if (f.r > 0) d = Math.min(d, Math.hypot(x - f.x, y - f.y) - f.r)
  // A new fire starts as a neat dot and gets ragged as it grows.
  const rough = Math.min(1, Math.max(scroll * 6, ...fires.map((f) => f.r * 4)))
  return d + n * ROUGHNESS * rough
}

function noiseAt(noise: Uint8Array, u: number, v: number) {
  const wrap = (t: number) => Math.floor((t - Math.floor(t)) * NOISE_SIZE) % NOISE_SIZE
  return noise[wrap(v) * NOISE_SIZE + wrap(u)] / 255
}

/** Holding this long, in seconds, is enough: let go and the sheet still burns. */
const CATCH_AFTER = 0.85

/**
 * The fires a finger lights. Hold still and one grows; drag and it leaves a trail. Let go early and
 * the paper closes up again; hold on past the catch and the whole sheet goes.
 */
export class Hand {
  fires: Fire[] = []
  held = 0
  caught = false
  private down = false

  press(x: number, y: number) {
    if (this.caught) return
    this.down = true
    this.fires.push({ x, y, r: 0.001 })
    if (this.fires.length > MAX_FIRES) this.fires.shift()
  }

  move(x: number, y: number) {
    if (!this.down || this.caught) return
    const last = this.fires[this.fires.length - 1]
    if (last && Math.hypot(x - last.x, y - last.y) > 0.09) this.press(x, y)
  }

  release() {
    this.down = false
  }

  /** Sets the whole sheet alight from a point, as the Next button does. */
  ignite(x: number, y: number) {
    this.press(x, y)
    this.caught = true
  }

  clear() {
    this.fires = []
    this.held = 0
    this.caught = false
    this.down = false
  }

  /** Moves time on. `reach` is the sheet's diagonal. Returns true once the sheet is all gone. */
  step(dt: number, reach: number) {
    if (this.down) this.held += dt
    if (this.held > CATCH_AFTER) this.caught = true
    if (!this.down && !this.caught) this.held = Math.max(0, this.held - dt * 2)
    const speed = this.caught ? 0.55 + this.biggest() * 1.7 : this.down ? 0.2 : -0.45
    for (const f of this.fires) f.r += speed * dt
    this.fires = this.fires.filter((f) => f.r > 0)
    return this.caught && this.biggest() > reach + ROUGHNESS
  }

  biggest() {
    return this.fires.reduce((r, f) => Math.max(r, f.r), 0)
  }
}
