/**
 * The human pyramid: where each acrobat stands and how they're drawn. Pure, and shared by the SVG on
 * the site and the canvas behind the story picture, so both show the same pyramid.
 *
 * An acrobat's own coordinates start between their feet, with up as negative. Their shoulders are
 * ROW units up, which is where the next row's feet go.
 */
export const SPACING = 44
export const ROW = 70
/** Head and hat above the shoulders, or raised arms. */
export const HEADROOM = 40
const MAX_ROWS = 5
/** Bigger crews still count; only this many are drawn. */
export const MAX_DRAWN = 30

export type Spot = {
  x: number
  y: number
  /** Which ticket this is, in the order they were bought. Null for a place nobody has taken. */
  index: number | null
  /** Nobody stands on their shoulders, so their arms are free. */
  free: boolean
}

const capacity = (base: number) => {
  let sum = 0
  for (let row = 0; row < Math.min(base, MAX_ROWS); row++) sum += base - row
  return sum
}

/** The smallest pyramid everyone fits in, filled from the bottom, with the places left to take. */
export function layoutPyramid(count: number) {
  const drawn = Math.min(Math.max(0, Math.floor(count)), MAX_DRAWN)
  let base = 2
  while (capacity(base) < drawn) base++
  const rows = Math.min(base, MAX_ROWS)
  const width = base * SPACING
  const spots: Spot[] = []
  const rowStart: number[] = []
  for (let row = 0; row < rows; row++) {
    rowStart.push(spots.length)
    for (let i = 0; i < base - row; i++) {
      const index = spots.length < drawn ? spots.length : null
      spots.push({ x: (i + 0.5 + row / 2) * SPACING, y: -row * ROW, index, free: true })
    }
  }
  // Each acrobat stands on the two below them.
  for (let row = 1; row < rows; row++) {
    for (let i = 0; i < base - row; i++) {
      if (spots[rowStart[row] + i].index === null) continue
      spots[rowStart[row - 1] + i].free = false
      spots[rowStart[row - 1] + i + 1].free = false
    }
  }
  return {
    width,
    height: rows * ROW + HEADROOM,
    spots,
    empty: spots.length - drawn,
    /** Tickets that didn't fit in the drawing. */
    more: Math.max(0, Math.floor(count) - drawn),
  }
}

/** One stroke or filled shape. `d` is an SVG path, which a canvas can draw too. */
export type Shape = { d: string; fill?: string; stroke?: string; width?: number }

const PAPER = '#e2d6bf'
const INK = '#0d0909'
const GOLD = '#f2d38a'
/** Suit, then its trim. */
const SUITS = [
  ['#b02226', PAPER],
  [PAPER, '#9e1b1f'],
  [GOLD, '#6e1418'],
  ['#7d8f8a', PAPER],
  ['#c9793a', INK],
] as const

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`

const HEAD_Y = -84
/** Whistler heads: top hat, toque, headphones, goggles, bucket hat, party hat, bare. */
const HATS: Array<(trim: string) => Shape[]> = [
  () => [
    { d: 'M-12 -90H12', stroke: INK, width: 3.5 },
    { d: 'M-7.5 -91V-105H7.5V-91Z', fill: INK },
    { d: 'M-7.5 -93.5H7.5', stroke: '#b02226', width: 3 },
  ],
  (trim) => [
    { d: 'M-9 -87C-9 -99 9 -99 9 -87Z', fill: '#9e1b1f' },
    { d: 'M-9 -87.5H9', stroke: trim, width: 4 },
    { d: circle(0, -99, 3.4), fill: trim },
  ],
  () => [
    { d: 'M-9 -84C-10 -98 10 -98 9 -84', stroke: INK, width: 3 },
    { d: 'M-9 -87V-80', stroke: GOLD, width: 5 },
    { d: 'M9 -87V-80', stroke: GOLD, width: 5 },
  ],
  () => [
    { d: 'M-8 -86H8', stroke: INK, width: 7 },
    { d: 'M-4 -87H4', stroke: '#e5383b', width: 3 },
  ],
  (trim) => [
    { d: 'M-7 -88L-5 -97H5L7 -88Z', fill: trim },
    { d: 'M-11 -86L-7 -89H7L11 -86', stroke: trim, width: 3 },
  ],
  (trim) => [
    { d: 'M-6 -91L0 -108L6 -91Z', fill: '#b02226' },
    { d: circle(0, -108, 2.6), fill: trim },
  ],
  () => [],
]

/** Coprime steps, so neighbours rarely match. */
const lookOf = (index: number) => ({ suit: SUITS[(index * 3) % SUITS.length], hat: HATS[(index * 4 + 1) % HATS.length] })

const LEGS = 'M-13 -2L-5 -37M13 -2L5 -37'
const BODY = 'M-10 -69Q0 -73 10 -69L6.5 -36H-6.5Z'
const ON_HIPS = 'M-9 -66L-18 -54L-8 -43M9 -66L18 -54L8 -43'
const ARMS_UP = 'M-9 -66L-19 -92M9 -66L19 -92'
const ONE_UP = 'M-9 -66L-19 -92M9 -66L18 -54L8 -43'

/** The acrobat for one ticket. Always the same look for the same place in the crew. */
export function acrobat(index: number, free: boolean): Shape[] {
  const { suit, hat } = lookOf(index)
  const [colour, trim] = suit
  const arms = !free ? ON_HIPS : index % 3 === 2 ? ONE_UP : ARMS_UP
  return [
    { d: LEGS, stroke: colour, width: 7.5 },
    { d: arms, stroke: colour, width: 6 },
    { d: BODY, fill: colour },
    index % 2 ? { d: 'M-7 -58H7M-6 -50H6', stroke: trim, width: 3 } : { d: 'M0 -70V-38', stroke: trim, width: 3.5 },
    { d: 'M-7 -39H7', stroke: trim, width: 3.5 },
    { d: circle(0, HEAD_Y, 8), fill: PAPER },
    ...hat(trim),
  ]
}

/** The outline of a place nobody has taken. */
export const OUTLINE = [LEGS, BODY, circle(0, HEAD_Y, 8)].join('')

/** "Maya, Jo and 3 more". Tickets with no name are only counted. */
export function crewNames(heads: Array<string | null>, show = 6) {
  const named = heads.filter((h): h is string => Boolean(h))
  const shown = named.slice(0, show)
  const rest = heads.length - shown.length
  if (!shown.length) return ''
  if (rest) return `${shown.join(', ')} and ${rest} more`
  return shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`
}
