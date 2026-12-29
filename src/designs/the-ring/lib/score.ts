import { hash, randomFrom } from './figure'

/**
 * How each night moves. The rhythm that shakes the sand, and the colour of the lights, come from the
 * genres on the bill. Nothing is played out loud.
 */
export type Style = 'garage' | 'bassline' | 'house' | 'techno' | 'hard' | 'trance' | 'dnb'

type Recipe = { bpm: [number, number]; swing: number; kick: number[]; snare: number[]; bass: Bass; light: Light }
type Bass = 'wobble' | 'offbeat' | 'rolling' | 'reese'
/** Colour of the lights, as red, green and blue from 0 to 1. */
export type Light = readonly [number, number, number]

const RED: Light = [0.9, 0.16, 0.15]
const AMBER: Light = [0.95, 0.42, 0.12]
const MAGENTA: Light = [0.85, 0.13, 0.42]
const VIOLET: Light = [0.5, 0.2, 0.9]
const FOUR = [0, 4, 8, 12]

export const RECIPES: Record<Style, Recipe> = {
  garage: { bpm: [130, 134], swing: 0.3, kick: [0, 10], snare: [4, 12], bass: 'wobble', light: AMBER },
  bassline: { bpm: [138, 142], swing: 0.2, kick: FOUR, snare: [4, 12], bass: 'wobble', light: MAGENTA },
  house: { bpm: [124, 128], swing: 0.15, kick: FOUR, snare: [4, 12], bass: 'offbeat', light: AMBER },
  techno: { bpm: [138, 144], swing: 0, kick: FOUR, snare: [12], bass: 'rolling', light: RED },
  hard: { bpm: [148, 154], swing: 0, kick: FOUR, snare: [4, 12], bass: 'offbeat', light: RED },
  trance: { bpm: [138, 142], swing: 0, kick: FOUR, snare: [4, 12], bass: 'offbeat', light: VIOLET },
  dnb: { bpm: [172, 176], swing: 0, kick: [0, 10], snare: [4, 12], bass: 'reese', light: VIOLET },
}

/** First match wins, so "Speed Garage" is found before "Garage". */
const GENRES: [RegExp, Style][] = [
  [/drum|dnb|jungle|breaks/i, 'dnb'],
  [/bassline|speed garage/i, 'bassline'],
  [/garage|ukg/i, 'garage'],
  [/hardstyle|hard house|bounce/i, 'hard'],
  [/trance/i, 'trance'],
  [/techno|hard groove/i, 'techno'],
  [/house|disco|groove|funk/i, 'house'],
]

export const styleOf = (genre: string): Style | null => GENRES.find(([re]) => re.test(genre))?.[1] ?? null

/** Each list is which of the bar's 16 steps that part lands on. */
export type Score = {
  style: Style
  bpm: number
  swing: number
  kick: number[]
  snare: number[]
  bass: number[]
  lead: number[]
  light: Light
}

/** The style most of the bill plays. A tie goes to the one named first. */
function mainStyle(genres: string[], seed: string): Style {
  const votes = new Map<Style, number>()
  for (const g of genres) {
    const s = styleOf(g)
    if (s) votes.set(s, (votes.get(s) ?? 0) + 1)
  }
  const [first] = [...votes].sort((a, b) => b[1] - a[1])
  if (first) return first[0]
  const all = Object.keys(RECIPES) as Style[]
  return all[hash(seed) % all.length]
}

const STEPS = Array.from({ length: 16 }, (_, i) => i)

export function scoreFor(seed: string, genres: string[] = [], style = mainStyle(genres, seed)): Score {
  const r = RECIPES[style]
  const next = randomFrom(hash(`${seed}/score`))
  const bass: Record<Bass, (i: number) => boolean> = {
    offbeat: (i) => i % 4 === 2,
    rolling: (i) => i % 4 !== 0,
    reese: (i) => [0, 6, 11].includes(i),
    wobble: (i) => i === 0 || ([3, 6, 7, 9, 11, 14].includes(i) && next() < 0.62),
  }
  return {
    style,
    bpm: Math.round(r.bpm[0] + next() * (r.bpm[1] - r.bpm[0])),
    swing: r.swing,
    kick: r.kick,
    snare: r.snare,
    bass: STEPS.filter(bass[r.bass]),
    // The hook: always at least three hits, so it reads as one.
    lead: STEPS.filter((i) => [0, 3, 6].includes(i) || next() < 0.22),
    light: r.light,
  }
}

/** Seconds from the start of a step to the next one. Swing makes every other step late. */
export function stepLength(score: Pick<Score, 'bpm' | 'swing'>, step: number) {
  const even = 60 / score.bpm / 4
  return step % 2 === 0 ? even * (1 + score.swing) : even * (1 - score.swing)
}
