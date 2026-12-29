/**
 * The real mountains around Whistler: 26 km square of surveyed elevation, baked by
 * src/designs/last-light/scripts/bake-terrain.py. Along with each height it holds how high the ridges stand towards
 * the winter sunset and sunrise, so shadows climb the slopes the way they do in life.
 */
export const GRID = 640
/** Kilometres across. x runs east, z runs south, from the middle of the square. */
export const SIZE = 26
/** Mountains are drawn a little taller than life, as the eye remembers them. */
export const TALLER = 1.45

export const PLACES = {
  village: [-0.71, -4.4],
  whistlerPeak: [-0.86, 1.8],
  roundhouse: [-0.29, 0.7],
  rendezvous: [2.0, -1.95],
  creekside: [-3.22, -2.0],
  blackcomb: [5.22, -1.45],
} as const

export type Terrain = {
  /** Metres above sea level, row by row from the north-west corner. */
  heights: Float32Array
  /** Ridge angles towards sunset and sunrise, sixths of a degree, on a half-size grid. */
  sunset: Uint8Array
  dawn: Uint8Array
}

/** Undoes the packing in bake-terrain.py: zigzagged steps along each row, in 2 m units. */
export function unpackTerrain(raw: Uint8Array, n = GRID): Terrain {
  const cells = n * n
  const half = cells / 4
  if (raw.length !== cells * 2 + half * 2) throw new Error('Unexpected elevation file')
  const heights = new Float32Array(cells)
  for (let row = 0; row < n; row++) {
    let v = row ? heights[(row - 1) * n] / 2 : 0
    for (let col = 0; col < n; col++) {
      const i = row * n + col
      const z = raw[i] | (raw[cells + i] << 8)
      v += (z >>> 1) ^ -(z & 1)
      heights[i] = v * 2
    }
  }
  const angles = (from: number) => {
    const out = new Uint8Array(half)
    const w = n / 2
    for (let i = 0; i < half; i++) out[i] = (raw[from + i] + (i % w ? out[i - 1] : 0)) & 255
    return out
  }
  return { heights, sunset: angles(cells * 2), dawn: angles(cells * 2 + half) }
}

export async function loadTerrain(url: string): Promise<Terrain> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error(`Elevation: ${res.status}`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  // Some servers unzip it on the way; a gzip file starts 1f 8b.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return unpackTerrain(bytes)
  const body = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return unpackTerrain(new Uint8Array(await new Response(body).arrayBuffer()))
}

/** Height in scene units (km, drawn taller) at a point on the ground. */
export function groundAt({ heights }: Pick<Terrain, 'heights'>, x: number, z: number) {
  const at = (v: number) => Math.min(GRID - 1.001, Math.max(0, (v / SIZE + 0.5) * (GRID - 1)))
  const gx = at(x)
  const gz = at(z)
  const i = Math.floor(gx)
  const j = Math.floor(gz)
  const f = gx - i
  const g = gz - j
  const h = (a: number, b: number) => heights[b * GRID + a]
  const m = (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g
  return (m / 1000) * TALLER
}

/** The way down from a point: a line that always takes the steepest step, like a run or a creek. */
export function wayDown(terrain: Terrain, x: number, z: number, stopAt = 0.7 * TALLER) {
  const path: [number, number, number][] = []
  const step = 0.06
  let dx = 0
  let dz = 0
  for (let i = 0; i < 160; i++) {
    const y = groundAt(terrain, x, z)
    path.push([x, y, z])
    if (y < stopAt) break
    const e = 0.09
    const gx = groundAt(terrain, x - e, z) - groundAt(terrain, x + e, z)
    const gz = groundAt(terrain, x, z - e) - groundAt(terrain, x, z + e)
    // Carry on a little the way it was going, so it rolls over small dips.
    dx = dx * 0.72 + gx
    dz = dz * 0.72 + gz
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    x += dx * step
    z += dz * step
  }
  return path
}
