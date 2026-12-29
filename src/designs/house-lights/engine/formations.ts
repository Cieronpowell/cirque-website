import { ROOM } from './journey'

/** Bulbs as x, y, z, size, one after another. A bulb of size 0 is off. */
export type Bulbs = Float32Array

/** The same "random" numbers every time, so the bulbs don't jump between visits or in screenshots. */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Mask = { alpha: Uint8ClampedArray | Uint8Array; width: number; height: number }

/** Rows of bulbs filling a shape, like a light board: as many as fit without going over `max`. */
export function stipple(mask: Mask, max: number): { points: [number, number][]; pitch: number } {
  const at = (pitch: number) => {
    const points: [number, number][] = []
    for (let row = 0, y = pitch / 2; y < mask.height; row++, y += pitch * 0.866) {
      for (let x = row % 2 ? pitch : pitch / 2; x < mask.width; x += pitch) {
        if (mask.alpha[Math.floor(y) * mask.width + Math.floor(x)] > 127) points.push([x, y])
      }
    }
    return points
  }
  let lo = 2
  let hi = Math.max(mask.width, mask.height)
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (at(mid).length > max) lo = mid
    else hi = mid
  }
  return { points: at(hi), pitch: hi }
}

type Put = (x: number, y: number, z: number, size: number) => void

/** Fills a set of bulbs. Whatever isn't used hangs in the air as faint dust. */
export function build(count: number, fill: (put: Put, left: () => number) => void): Bulbs {
  const out = new Float32Array(count * 4)
  let n = 0
  fill(
    (x, y, z, size) => {
      if (n < count) out.set([x, y, z, size], n++ * 4)
    },
    () => count - n,
  )
  const rnd = seeded(count)
  for (; n < count; n++) {
    const a = rnd() * Math.PI * 2
    const r = Math.sqrt(rnd()) * 22
    out.set([Math.cos(a) * r, 0.5 + rnd() * 18, Math.sin(a) * r, 0.02 + rnd() * 0.025], n * 4)
  }
  return out
}

export const RIBS = 28

/** Height and radius of the tent roof, from the crown (0) to the eave (1). */
export function roof(t: number) {
  return { r: 1.6 + (ROOM.radius - 1.6) * t, y: ROOM.eave + (ROOM.crown - ROOM.eave) * Math.pow(1 - t, 1.75) }
}

/** Strings of bulbs up every seam of the roof, with a ring at the crown and swags round the eave. */
export function tentStrings(put: Put, count: number) {
  const perRib = Math.floor((count * 0.72) / RIBS)
  for (let rib = 0; rib < RIBS; rib++) {
    const a = (rib / RIBS) * Math.PI * 2
    for (let i = 0; i < perRib; i++) {
      const { r, y } = roof((i + 0.5) / perRib)
      put(Math.sin(a) * r * 0.985, y - 0.25, Math.cos(a) * r * 0.985, 0.13)
    }
  }
  const rest = count - perRib * RIBS
  for (let i = 0; i < rest; i++) {
    const a = (i / rest) * Math.PI * 2
    const swag = Math.abs(Math.sin((a * RIBS) / 2))
    put(Math.sin(a) * (ROOM.radius - 0.6), ROOM.eave - 0.2 - swag * 1.1, Math.cos(a) * (ROOM.radius - 0.6), 0.12)
  }
}

/** Bulbs filling a shape on an upright board, `width` metres wide and centred on `at`. */
export function board(put: Put, mask: Mask, max: number, at: [number, number, number], width: number, yaw = 0) {
  const { points, pitch } = stipple(mask, max)
  const scale = width / mask.width
  const size = Math.max(0.06, pitch * scale * 0.62)
  for (const [px, py] of points) {
    const x = (px - mask.width / 2) * scale
    put(at[0] + x * Math.cos(yaw), at[1] - (py - mask.height / 2) * scale, at[2] - x * Math.sin(yaw), size)
  }
}

/** Evenly spaced bulbs round an upright rectangle. */
export function frame(put: Put, count: number, at: [number, number, number], w: number, h: number, yaw: number, size: number) {
  for (let i = 0; i < count; i++) {
    let d = (i / count) * 2 * (w + h)
    let x: number
    let y: number
    if (d < w) [x, y] = [d - w / 2, h / 2]
    else if ((d -= w) < h) [x, y] = [w / 2, h / 2 - d]
    else if ((d -= h) < w) [x, y] = [w / 2 - d, -h / 2]
    else [x, y] = [-w / 2, d - w - h / 2]
    put(at[0] + x * Math.cos(yaw), at[1] + y, at[2] - x * Math.sin(yaw), size)
  }
}

/** Four rows of bulbs round the peaked doorway the curtain opens onto. */
export function arch(put: Put, count: number) {
  const rows = 4
  const per = Math.floor(count / rows)
  for (let row = 0; row < rows; row++) {
    const half = 4.35 + row * 0.42
    const wall = 5.6
    const peak = 10.4 + row * 0.55
    for (let i = 0; i < per; i++) {
      const s = (i / (per - 1)) * 2 - 1
      const side = Math.sign(s) || 1
      const d = 1 - Math.abs(s)
      // Up the side for the first part, then a curve in to the point.
      const up = Math.min(1, d / 0.46)
      const over = Math.max(0, (d - 0.46) / 0.54)
      put(side * half * (1 - over), wall * up + (peak - wall) * over ** 2, ROOM.curtainZ + 1.5, 0.15)
    }
  }
}

/** Sun rays fanning out behind the DJ booth. */
export function rays(put: Put, count: number) {
  const spokes = 26
  const per = Math.floor(count / spokes)
  for (let s = 0; s < spokes; s++) {
    const a = (s / (spokes - 1)) * Math.PI
    const long = s % 2 ? 11 : 8
    for (let i = 0; i < per; i++) {
      const r = 4.6 + (i / per) * long
      put(Math.cos(a) * r, 2.6 + Math.sin(a) * r * 0.92, ROOM.stageZ - 3.4, 0.1 + 0.09 * (i / per))
    }
  }
}

/** Tilted rings of light circling the mirror ball. */
export function halo(put: Put, count: number) {
  const [bx, by, bz] = ROOM.ball
  const rings = [3.6, 4.5, 6, 8.2]
  const total = rings.reduce((a, b) => a + b)
  for (const [n, r] of rings.entries()) {
    const here = Math.floor((count * r) / total)
    const tilt = 0.35 - n * 0.22
    for (let i = 0; i < here; i++) {
      const a = (i / here) * Math.PI * 2
      put(bx + Math.cos(a) * r, by + Math.sin(a) * r * Math.sin(tilt), bz + Math.sin(a) * r * Math.cos(tilt), 0.09)
    }
  }
}

/** The Cirque's eight-pointed star laid out on the ring floor, seen from the roof. */
export function star(put: Put, count: number) {
  const outline = Math.floor(count * 0.62)
  const tips = 16
  const radius = (k: number) => (k % 2 ? 1.2 : k % 4 ? 3 : 4.9)
  for (let i = 0; i < outline; i++) {
    const layer = 1 - Math.floor(i / (outline / 2)) * 0.2
    const p = ((i % (outline / 2)) / (outline / 2)) * tips
    const k = Math.floor(p)
    const f = p - k
    const [a, b] = [(k / tips) * Math.PI * 2, ((k + 1) / tips) * Math.PI * 2]
    const [ra, rb] = [radius(k) * layer, radius((k + 1) % tips) * layer]
    put(Math.sin(a) * ra * (1 - f) + Math.sin(b) * rb * f, 0.35, Math.cos(a) * ra * (1 - f) + Math.cos(b) * rb * f, 0.1)
  }
  const ring = count - outline
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2 * 2
    const r = i < ring / 2 ? 5.5 : 5.95
    put(Math.sin(a) * r, 0.6, Math.cos(a) * r, 0.1)
  }
}
