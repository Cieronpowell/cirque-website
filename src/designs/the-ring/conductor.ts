import type { Night } from './lib/night'
import { stepLength, type Score } from './lib/score'

/** How hard the sand is shaken: all of it, without the drums, or gently. */
export type Mood = 'full' | 'break' | 'street'

/** What the picture needs to know each frame. Ages are in seconds since the last hit. */
export type Beat = {
  now: number
  step: number
  kick: number
  bass: number
  lead: number
  snare: number
  /** How lively the room is, 0 to 1. */
  open: number
  /** Seconds since a new night dropped. */
  drop: number
  /** How far the pattern has moved from its home note, in semitones. Lower makes bigger ripples. */
  shift: number
}

type Mark = { at: number; kind: string; step: number; shift?: number }

const AHEAD = 0.14
const LONG_AGO = 99
const clock = () => performance.now() / 1000

/** Keeps time for the picture, so the sand, the lights and the names all move together. It makes no sound. */
export class Conductor {
  private night: Night | null = null
  private next: Night | null = null
  /** What the page wants, kept while a DJ is shown over it. */
  private asked: Night | null = null
  private solist: Night | null = null
  private mood: Mood = 'full'
  private step = 0
  private bar = 0
  private nextAt = 0
  private marks: Mark[] = []
  private last: Record<string, number> = {}
  private shown = 0
  private shift = 0
  private listeners = new Set<() => void>()
  private up: Night | null = null

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  /** The night on show. */
  snapshot = () => this.up

  /** Lines up a night. It drops on the next half bar, the way a DJ would bring it in. */
  play(night: Night) {
    this.asked = night
    if (!this.solist) this.line(night)
  }

  /** Shows one DJ over whatever the page asks for, until called with null. */
  solo(night: Night | null) {
    this.solist = night
    const up = night ?? this.asked
    if (up) this.line(up)
  }

  private line(night: Night) {
    if (night.id === (this.next ?? this.night)?.id) return
    this.next = night
    if (!this.night) this.bringIn(clock())
    this.up = night
    this.listeners.forEach((fn) => fn())
  }

  setMood(mood: Mood) {
    this.mood = mood
  }

  private bringIn(at: number) {
    const first = !this.night
    this.night = this.next
    this.next = null
    this.step = 0
    this.bar = 0
    if (!first) this.marks.push({ at, kind: 'drop', step: 0 })
  }

  /** One shake, for a typed character. */
  tap() {
    this.marks.push({ at: clock(), kind: 'kick', step: this.shown })
  }

  private schedule() {
    const now = clock()
    // After a pause (another tab, a slow phone) pick the beat up from here instead of catching up.
    if (this.nextAt < now - 0.3) this.nextAt = now + 0.02
    while (this.night && this.nextAt < now + AHEAD) {
      if (this.next && this.step % 8 === 0) this.bringIn(this.nextAt)
      const { score } = this.night
      this.playStep(score, this.nextAt)
      this.nextAt += stepLength(score, this.step)
      this.step = (this.step + 1) % 16
      if (this.step === 0) this.bar++
    }
  }

  private playStep(score: Score, at: number) {
    const { step, bar } = this
    const hit = (kind: string) => this.marks.push({ at, kind, step })
    const phrase = bar % 8
    // Eight bars to a phrase, moving down and back up; the kick drops out just before it turns over.
    this.marks.push({ at, kind: 'step', step, shift: [0, 0, 0, 0, -4, -4, -2, -2][phrase] })
    const fill = phrase === 7 && step >= 12
    const drums = this.mood !== 'break' || this.solist !== null
    if (drums && score.kick.includes(step) && !fill) hit('kick')
    if ((drums && score.snare.includes(step)) || (fill && step % 2 === 1)) hit('snare')
    if (score.bass.includes(step)) hit('bass')
    // The hook sits out every other pair of bars, so it stays welcome.
    if (score.lead.includes(step) && (phrase % 4 >= 2 || !drums)) hit('lead')
  }

  /** Where the beat is right now, for the picture. */
  beat(): Beat {
    this.schedule()
    const now = clock()
    const rest: Mark[] = []
    for (const m of this.marks) {
      if (m.at > now) rest.push(m)
      else if (m.kind === 'step') {
        this.shown = m.step
        this.shift = m.shift ?? 0
      } else this.last[m.kind] = m.at
    }
    this.marks = rest
    const age = (kind: string) => (kind in this.last ? now - this.last[kind] : LONG_AGO)
    return {
      now,
      step: this.shown,
      shift: this.shift,
      kick: age('kick'),
      bass: age('bass'),
      lead: age('lead'),
      snare: age('snare'),
      drop: age('drop'),
      open: this.mood === 'street' ? 0.25 : 1,
    }
  }
}

/** One per visit: it carries on while the visitor moves between pages. */
export const conductor = new Conductor()
