/** Everything broken so far. The bill is worked out from this alone. */
export type Damage = {
  /** Letters of the sign that have come down, in the order they went. */
  letters: string[]
  bulbs: number
  panes: number
  bricks: number
  swings: number
  /** The hardest hit, 0 to 1. */
  hardest: number
  seconds: number
}

export const NO_DAMAGE: Damage = { letters: [], bulbs: 0, panes: 0, bricks: 0, swings: 0, hardest: 0, seconds: 0 }

/** The stages, in order: smash the sign, then the poster cases, then the wall, then you're in. */
export type Stage = 'sign' | 'cases' | 'wall' | 'inside'
export const nextStage = (stage: Stage, cases: number): Stage =>
  stage === 'sign' ? (cases ? 'cases' : 'wall') : stage === 'cases' ? 'wall' : 'inside'

export type BillLine = { label: string; amount: number }

const LETTER = 1450
const BULB = 18
const PANE = 680
const BRICK = 42

const totalOf = (lines: BillLine[]) => lines.reduce((sum, l) => sum + l.amount, 0)

/** What has been broken so far, for the running total. */
export function breakages(damage: Damage): BillLine[] {
  const lines: BillLine[] = []
  const add = (count: number, label: string, each: number) => count && lines.push({ label: `${count} × ${label}`, amount: count * each })
  add(damage.letters.length, damage.letters.length === 1 ? 'sign letter, hand painted' : 'sign letters, hand painted', LETTER)
  add(damage.bulbs, damage.bulbs === 1 ? 'light bulb' : 'light bulbs', BULB)
  add(damage.panes, damage.panes === 1 ? 'pane of glass' : 'panes of glass', PANE)
  add(damage.bricks, damage.bricks === 1 ? 'brick' : 'bricks', BRICK)
  return lines
}
export const runningTotal = (damage: Damage) => totalOf(breakages(damage))

/** The joke bill, in whole dollars. Harder and faster hits cost more, so there is a score to beat. */
export function billFor(damage: Damage) {
  const lines = breakages(damage)
  const force = Math.round(damage.hardest * 100) * 25
  if (force) lines.push({ label: 'Excessive force', amount: force })
  // Quick work leaves the staff no time to react: 60 dollars for every second under a minute and a half.
  const haste = damage.letters.length ? Math.max(0, Math.round(90 - damage.seconds)) * 60 : 0
  if (haste) lines.push({ label: 'No warning given', amount: haste })
  return { lines, total: totalOf(lines) }
}

const dollars = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
export const billAmount = (n: number) => dollars.format(n)

const MOST = 99_999
/** A friend's total from a shared link (`?beat=18940`), or null if it isn't a believable one. */
export function beatFrom(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string' || !/^\d{1,5}$/.test(value)) return null
  const n = Number(value)
  return n > 0 && n <= MOST ? n : null
}

export const beatLink = (origin: string, total: number) => `${origin}/?beat=${Math.min(MOST, Math.max(1, Math.round(total)))}`
