import { BPM, LOOP } from './tune'

/** How fast it turns when left alone, where 1 is the pattern at full tempo. */
export const IDLE = 0.7
/** Past this speed the lights stop following the drums, so scratching can't make the page flash. */
const CALM = 1.1
/** Radians of record per beat while the label is in view. A lazy turn: the real 33 would blur it. */
const LABEL_TURN = 0.62

/**
 * The turntable. It keeps the record's speed (1 is normal, below 0 is backwards) and its place in
 * the pattern, and knows nothing about the picture, which reads from it.
 */
export function createDeck() {
  let speed = 0
  let beat = 0
  let pulse = 0
  let steady = 1
  let label = 0
  let held: number | null = null
  let spinback = 0
  let settled = false
  let pace = IDLE
  return {
    get speed() {
      return speed
    },
    /** Where the needle is in the pattern, always between 0 and LOOP. */
    get beat() {
      return beat
    },
    get label() {
      return label
    },
    /** How strongly the lights follow the drums, 0 to 1. Goes at once with speed, and comes back slowly. */
    get pulse() {
      return pulse
    },
    /** 1 at ordinary speeds and at rest, 0 when spun too fast to follow. Comes back slowly too. */
    get steady() {
      return steady
    },
    get rewinding() {
      return spinback > 0
    },
    /** A hand on the record. `push` is the speed it is being dragged at. */
    hold(push: number) {
      held = Math.max(-6, Math.min(6, push))
    },
    release() {
      held = null
    },
    /** Pulls the record back hard for this many seconds. */
    rewind(seconds: number) {
      spinback = seconds
    },
    /** How fast it turns when nobody is touching it. */
    pace(to: number) {
      pace = to
    },
    /** Brings the label round the right way up, for reading. */
    settle(on: boolean) {
      settled = on
    },
    tick(seconds: number) {
      const dt = Math.min(seconds, 0.1)
      if (spinback > 0) {
        spinback = Math.max(0, spinback - dt)
        speed += (-9 - speed) * (1 - Math.exp(-dt * 7))
        // The needle drops back in at the top of the pattern, whatever the spin left behind.
        if (spinback === 0) {
          speed = 0
          beat = 0
        }
      } else if (held !== null) speed += (held - speed) * (1 - Math.exp(-dt * 30))
      else speed += (pace - speed) * (1 - Math.exp(-dt * 4))
      const fast = Math.abs(speed)
      const slowEnough = Math.max(0, Math.min(1, 1 - (fast - CALM) / 0.4))
      steady = Math.min(slowEnough, steady + dt * 0.8)
      pulse = Math.min(slowEnough * Math.min(1, fast), pulse + dt * 0.8)
      const moved = (speed * dt * BPM) / 60
      beat = (((beat + moved) % LOOP) + LOOP) % LOOP
      if (settled && held === null && spinback === 0) {
        const near = Math.round(label / (Math.PI * 2)) * Math.PI * 2
        label += (near - label) * (1 - Math.exp(-dt * 3))
      } else label += moved * LABEL_TURN
    },
  }
}
export type Deck = ReturnType<typeof createDeck>
