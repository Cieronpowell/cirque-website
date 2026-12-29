/**
 * The night's clock, shared by the page and the 3D scene. Scrolling gives one number, `t`: the whole
 * part is the chapter, the rest is how far through it you are. Plain functions, no DOM or WebGL.
 */
export const CHAPTERS = [
  { id: 'last-light', label: 'Last light', place: 'Above the valley' },
  { id: 'village', label: 'The village', place: 'Village Stroll' },
  { id: 'doors', label: 'Doors', place: 'The queue' },
  { id: 'peak', label: 'Peak', place: 'The floor' },
  { id: 'walk-home', label: 'Walk home', place: 'Under the snow' },
  { id: 'first-chair', label: 'First chair', place: 'Top of the lift' },
] as const

export type ChapterId = (typeof CHAPTERS)[number]['id']

/** Minutes after midnight on the evening it starts, at each point on the scroll. A December night. */
const CLOCK: [t: number, minutes: number][] = [
  [0, 16 * 60 + 12],
  [0.9, 18 * 60 + 5],
  [1, 19 * 60 + 40],
  [1.95, 21 * 60 + 52],
  [2.6, 22 * 60 + 41],
  [3, 23 * 60 + 58],
  [3.95, 25 * 60 + 56],
  [4.05, 26 * 60 + 9],
  [4.9, 28 * 60 + 40],
  [5.1, 31 * 60 + 12],
  [5.9, 32 * 60 + 30],
  [6, 32 * 60 + 30],
]

export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const smooth = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a))
  return x * x * (3 - 2 * x)
}

/** A value at `t` along [t, value] stops. `ease` rounds the corners; the clock runs straight. */
export function track(t: number, stops: readonly (readonly [number, number])[], ease = true) {
  if (t <= stops[0][0]) return stops[0][1]
  for (let i = 1; i < stops.length; i++) {
    const [b, vb] = stops[i]
    if (t > b) continue
    const [a, va] = stops[i - 1]
    const x = (t - a) / (b - a)
    return va + (vb - va) * (ease ? x * x * (3 - 2 * x) : x)
  }
  return stops[stops.length - 1][1]
}

/** The same for lists of numbers: camera positions and colours. */
export function trackVec(t: number, stops: readonly (readonly [number, readonly number[]])[]) {
  return stops[0][1].map((_, i) => track(t, stops.map(([at, v]) => [at, v[i]] as const)))
}

/** The time on the clock at `t`, e.g. "4:12 PM". */
export function clockAt(t: number) {
  const minutes = Math.round(track(t, CLOCK, false)) % (24 * 60)
  const h = Math.floor(minutes / 60)
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export type Span = { top: number; height: number }

/** Where a scroll position falls in the night, given where each chapter starts on the page. */
export function progressAt(scrollY: number, spans: readonly Span[]) {
  for (let i = spans.length - 1; i > 0; i--) {
    if (scrollY >= spans[i].top) return i + clamp((scrollY - spans[i].top) / spans[i].height, 0, 0.9999)
  }
  return spans.length ? clamp((scrollY - spans[0].top) / spans[0].height, 0, 0.9999) : 0
}

export const chapterAt = (t: number) => CHAPTERS[clamp(Math.floor(t), 0, CHAPTERS.length - 1)]

/** Where the walker is in the street: slows at each of `count` signs so it can be read, then moves on. */
export function strollStops(count: number) {
  return Array.from({ length: count }, (_, i) => (i + 0.75) / (count + 0.6))
}

/** Metres walked at `p` (0 to 1) through the village, pausing `reading` metres short of each sign. */
export function strollDistance(p: number, signs: readonly number[], length: number, reading = 4.4) {
  const at = strollStops(signs.length)
  const stops: [number, number][] = [[0, 0]]
  signs.forEach((z, i) => {
    const half = 0.3 / (signs.length + 0.6)
    stops.push([at[i] - half, z - reading - 0.35], [at[i] + half, z - reading + 0.35])
  })
  stops.push([1, length])
  return track(p, stops)
}

/** Acts share the peak chapter evenly, after a moment to walk in and before the lights come up. */
export const PEAK = { from: 0.1, length: 0.86 }

/** Where to stand when nothing should move by itself: one still per thing there is to see. */
export function stillAt(t: number, signs: number, acts: number) {
  const chapter = clamp(Math.floor(t), 0, CHAPTERS.length - 1)
  const p = t - chapter
  const nearest = (stops: number[]) => stops.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a), stops[0])
  switch (chapter) {
    case 0:
      return p < 0.5 ? 0.02 : 0.6
    case 1:
      return 1 + nearest(signs ? strollStops(signs) : [0.4])
    case 2:
      return 2.35
    case 3:
      return 3 + nearest(Array.from({ length: Math.max(acts, 1) }, (_, i) => PEAK.from + (PEAK.length * (i + 0.7)) / Math.max(acts, 1)))
    case 4:
      return 4.4
    default:
      return 5.7
  }
}
