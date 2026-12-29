/**
 * The pattern cut into the record: a UK garage drum and bass pattern for each side. The site is
 * silent. This only gives the groove real bumps, in the right places, that the needle rides over.
 */
export const BPM = 132
/** Beats before the pattern repeats: eight bars. */
export const LOOP = 32

export type Side = 'A' | 'B'
export type Part = 'kick' | 'snare' | 'hat' | 'bass'
/** `length` is in beats. */
export type Hit = { beat: number; part: Part; level: number; length?: number }

/** Garage lives in the shuffle: every second sixteenth lands late. */
export const swing = (step: number) => step / 4 + (step % 2 ? 0.07 : 0)

type Steps = [step: number, level: number, length?: number][]
const bars: Record<Side, (bar: number) => Record<Part, Steps>> = {
  // Two-step: the kick skips the third beat, which is what makes it lean.
  A: (bar) => ({
    kick:
      bar % 2
        ? [
            [0, 1],
            [10, 0.95],
            [15, 0.5],
          ]
        : [
            [0, 1],
            [10, 0.95],
          ],
    snare: [
      [4, 1],
      [12, 1],
    ],
    hat: [
      [1, 0.35],
      [2, 0.8],
      [3, 0.4],
      [6, 0.85],
      [7, 0.45],
      [9, 0.4],
      [11, 0.5],
      [14, 0.8],
      [15, 0.4],
    ],
    bass:
      bar % 2
        ? [
            [2, 0.9, 0.5],
            [6, 0.9, 0.3],
            [9, 0.9, 0.4],
            [14, 0.9, 0.5],
          ]
        : [
            [0, 0.9, 0.9],
            [6, 0.9, 0.3],
            [7, 0.9, 0.6],
            [13, 0.9, 0.5],
          ],
  }),
  // Speed garage: four to the floor.
  B: (bar) => ({
    kick: [
      [0, 1],
      [4, 1],
      [8, 1],
      [12, 1],
    ],
    snare:
      bar % 4 === 3
        ? [
            [4, 0.9],
            [12, 0.9],
            [15, 0.5],
          ]
        : [
            [4, 0.9],
            [12, 0.9],
          ],
    hat: [
      [2, 0.8],
      [3, 0.4],
      [6, 0.8],
      [7, 0.4],
      [10, 0.8],
      [11, 0.4],
      [14, 0.8],
      [15, 0.4],
    ],
    bass:
      bar % 2
        ? [
            [2, 0.9, 0.45],
            [6, 0.9, 0.7],
            [13, 0.9, 0.7],
          ]
        : [
            [2, 0.9, 0.45],
            [6, 0.9, 0.45],
            [10, 0.9, 0.7],
          ],
  }),
}

export function hits(side: Side): Hit[] {
  const out: Hit[] = []
  for (let bar = 0; bar < LOOP / 4; bar++)
    for (const [part, steps] of Object.entries(bars[side](bar)) as [Part, Steps][])
      for (const [step, level, length] of steps)
        out.push({ beat: bar * 4 + swing(step), part, level, length })
  return out.sort((a, b) => a.beat - b.beat)
}

/** Points per beat in the cut. */
export const CUT = 64
const LANE = { kick: 0, snare: 1, hat: 2, bass: 3 } as const
const FADE = { kick: 0.42, snare: 0.3, hat: 0.14, bass: 0.25 }

/** How strong each part is all the way round the loop, four numbers per point: kick, snare, hats, bass. */
export function cut(side: Side): Float32Array {
  const n = LOOP * CUT
  const out = new Float32Array(n * 4)
  for (const h of hits(side)) {
    const start = Math.round(h.beat * CUT)
    const hold = h.length ?? 0
    for (let i = 0; i < CUT * (hold + FADE[h.part] * 4); i++) {
      const k = ((start + i) % n) * 4 + LANE[h.part]
      out[k] = Math.max(out[k], h.level * Math.exp(-Math.max(0, i / CUT - hold) / FADE[h.part]))
    }
  }
  return out
}
