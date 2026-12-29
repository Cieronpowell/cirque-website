import { hash, randomFrom } from './figure'

/**
 * What each night sounds like. The music is written by the site from the genres on the bill and
 * played with the browser's own synthesiser, so there are no recordings and nothing to license.
 */
export type Style = 'garage' | 'bassline' | 'house' | 'techno' | 'hard' | 'trance' | 'dnb'

type Recipe = { bpm: [number, number]; swing: number; kick: number[]; snare: number[]; bass: Bass; light: Light }
export type Bass = 'wobble' | 'offbeat' | 'rolling' | 'reese'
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

/** What to call each style on the page. */
export const STYLE_NAMES: Record<Style, string> = {
  garage: 'UK garage',
  bassline: 'Bassline',
  house: 'House',
  techno: 'Techno',
  hard: 'Hard house',
  trance: 'Trance',
  dnb: 'Drum and bass',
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

/** Minor pentatonic, in semitones: any of these notes sound right together. */
export const SCALE = [0, 3, 5, 7, 10] as const

export type Score = {
  style: Style
  bpm: number
  /** Lowest note of the bass, as a MIDI note number. */
  root: number
  swing: number
  /** Which of the bar's 16 steps each drum plays on. */
  kick: number[]
  snare: number[]
  hat: number[]
  bassKind: Bass
  /** Semitones above the root on each step, or null for silence. */
  bass: (number | null)[]
  lead: (number | null)[]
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

export function scoreFor(seed: string, genres: string[] = [], style = mainStyle(genres, seed)): Score {
  const r = RECIPES[style]
  const next = randomFrom(hash(`${seed}/score`))
  const note = () => SCALE[Math.floor(next() * SCALE.length)]
  const steps = Array.from({ length: 16 }, (_, i) => i)
  const bass = steps.map((i): number | null => {
    switch (r.bass) {
      case 'offbeat':
        return i % 4 === 2 ? (i === 14 ? note() : 0) : null
      case 'rolling':
        return i % 4 === 0 ? null : i > 12 ? note() : 0
      case 'reese':
        return i === 0 ? 0 : i === 6 || i === 11 ? note() : null
      case 'wobble':
        return i === 0 ? 0 : [3, 6, 7, 9, 11, 14].includes(i) && next() < 0.62 ? note() : null
    }
  })
  // The hook: a handful of notes, always at least three so there is something to hum.
  const lead = steps.map((i): number | null => ([0, 3, 6].includes(i) || next() < 0.22 ? 12 + note() : null))
  return {
    style,
    bpm: Math.round(r.bpm[0] + next() * (r.bpm[1] - r.bpm[0])),
    root: 29 + Math.floor(next() * 7),
    swing: r.swing,
    kick: r.kick,
    snare: r.snare,
    hat: steps.filter((i) => i % 4 === 2 || (i % 2 === 0 && style !== 'garage') || next() < 0.35),
    bassKind: r.bass,
    bass,
    lead,
    light: r.light,
  }
}

/** Seconds from the start of a step to the next one. Swing makes every other step late. */
export function stepLength(score: Pick<Score, 'bpm' | 'swing'>, step: number) {
  const even = 60 / score.bpm / 4
  return step % 2 === 0 ? even * (1 + score.swing) : even * (1 - score.swing)
}

/** Which note a typed character plays: any run of typing stays in key. */
export const keyNote = (char: string) => 24 + SCALE[hash(char) % SCALE.length] + 12 * (hash(char) % 2)
