/**
 * The shapes sand makes on a round plate when sound shakes it (cymatics). A figure is a sum of plane
 * waves spread evenly around the circle; grains come to rest where the sum is zero. The same seed
 * always gives the same figure, so an event, a DJ or an email address each has its own.
 *
 * The stage's shader (components/ring/shaders.ts) works out the same wave on the graphics chip.
 */
export type Figure = {
  /** Waves around half the circle, 4 to 8. The figure has twice as many points. */
  folds: number
  /** Ripples from the centre to the rim, for each of the two layered waves. */
  k1: number
  k2: number
  /** How strongly the second wave shows, 0.5 to 1.2. */
  mix: number
  /** Turn of the second wave against the first, in radians. */
  turn: number
}

/** A steady 32-bit number for any text (FNV-1a, then stirred). */
export function hash(text: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 13), 0x45d9f3b)
  return (h ^ (h >>> 16)) >>> 0
}

/** Repeatable random numbers from 0 to 1 (mulberry32). */
export function randomFrom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function figureFor(seed: string): Figure {
  const next = randomFrom(hash(seed))
  const folds = 4 + Math.floor(next() * 5)
  const k1 = 15 + next() * 9
  return {
    folds,
    k1,
    k2: k1 * (1.3 + next() * 0.6),
    mix: 0.5 + next() * 0.7,
    turn: next() < 0.5 ? 0 : Math.PI / (2 * folds),
  }
}

/** Height of the plate at a point, where the rim is 1 from the centre. Sand settles where it is 0. */
export function waveAt(f: Figure, x: number, y: number) {
  let a = 0
  let b = 0
  for (let i = 0; i < f.folds; i++) {
    const t = (Math.PI * i) / f.folds
    a += Math.cos(f.k1 * (x * Math.cos(t) + y * Math.sin(t)))
    b += Math.cos(f.k2 * (x * Math.cos(t + f.turn) + y * Math.sin(t + f.turn)))
  }
  return (a + f.mix * b) / f.folds
}

/** Resting places for `count` grains, for still pictures of a figure. */
export function settledGrains(f: Figure, count: number, seed = 1) {
  const next = randomFrom(seed)
  const grains: [number, number][] = []
  for (let tries = 0; grains.length < count && tries < count * 60; tries++) {
    const r = Math.sqrt(next())
    const t = next() * Math.PI * 2
    const x = r * Math.cos(t)
    const y = r * Math.sin(t)
    if (Math.abs(waveAt(f, x, y)) < 0.012 + 0.09 * next() ** 4) grains.push([x, y])
  }
  return grains
}
