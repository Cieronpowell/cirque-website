import type { Night } from '@/lib/ring/night'
import { keyNote, stepLength, type Score } from '@/lib/ring/score'
import { Synth, type Hit } from './synth'

/** How hard the music plays: all of it, without the drums, or as heard from the street. */
export type Mood = 'full' | 'break' | 'street'

/** What the picture needs to know each frame. Ages are in seconds since the last hit. */
export type Beat = {
  now: number
  step: number
  kick: number
  bass: number
  lead: number
  snare: number
  /** 0 on the street, 1 inside. */
  open: number
  /** Seconds since the doors opened or a new night dropped. */
  drop: number
  /** How far the tune has moved from its home note, in semitones. */
  shift: number
}

type Snapshot = { sound: boolean; opening: boolean; night: Night | null }
type Mark = { at: number; kind: string; step: number; shift?: number }

const AHEAD = 0.14
const LONG_AGO = 99

/**
 * Plays the score. One conductor serves the speakers and the picture, so they can't drift apart, and
 * it keeps time without any sound too: until the visitor asks to hear it, the site is a silent disco.
 */
export class Conductor {
  private ctx: AudioContext | null = null
  private synth: Synth | null = null
  private timer: ReturnType<typeof setInterval> | undefined
  private night: Night | null = null
  private next: Night | null = null
  /** What the page wants, kept while a DJ is played over it. */
  private asked: Night | null = null
  private solist: Night | null = null
  private mood: Mood = 'full'
  private step = 0
  private bar = 0
  private nextAt = 0
  private dropAt = Infinity
  private marks: Mark[] = []
  private last: Record<string, number> = {}
  private shown = 0
  private shift = 0
  private listeners = new Set<() => void>()
  private snap: Snapshot = { sound: false, opening: false, night: null }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  snapshot = () => this.snap
  private tell(change: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...change }
    this.listeners.forEach((fn) => fn())
  }

  private clock() {
    return this.snap.sound && this.ctx ? this.ctx.currentTime : performance.now() / 1000
  }

  /** Lines up a night. It drops on the next half bar, the way a DJ would bring it in. */
  play(night: Night) {
    this.asked = night
    if (!this.solist) this.line(night)
  }

  /** Plays one DJ over whatever the page asks for, until called with null. */
  solo(night: Night | null) {
    this.solist = night
    const up = night ?? this.asked
    if (up) this.line(up)
  }

  private line(night: Night) {
    if (night.id === (this.next ?? this.night)?.id) return
    this.next = night
    if (!this.night) this.bringIn(this.clock())
    this.tell({ night })
  }

  setMood(mood: Mood) {
    if (mood === this.mood) return
    this.mood = mood
    if (this.dropAt === Infinity) this.synth?.door(mood === 'street' ? 0.12 : 1, this.clock(), 0.35)
  }

  private bringIn(at: number) {
    const first = !this.night
    this.night = this.next
    this.next = null
    this.step = 0
    this.bar = 0
    if (!this.night) return
    this.synth?.setEcho((60 / this.night.score.bpm / 4) * 3, at)
    if (!first) this.marks.push({ at, kind: 'drop', step: 0 })
  }

  /** Turns the sound on. Must be called from a tap or key press, or the browser refuses. */
  async open() {
    if (this.snap.sound || this.snap.opening) return
    this.tell({ opening: true })
    // Without this, an iPhone on silent plays nothing.
    const session = (navigator as { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    try {
      this.ctx ??= new AudioContext({ latencyHint: 'playback' })
      this.synth ??= new Synth(this.ctx)
      await this.ctx.resume()
    } catch {
      this.ctx = this.synth = null
      this.tell({ opening: false })
      return
    }
    // Change clocks, then start a bar from the street: one bar of bass through the wall, then in.
    this.tell({ sound: true, opening: false })
    const now = this.clock()
    this.marks = []
    this.last = {}
    this.step = 0
    this.bar = 0
    this.nextAt = now + 0.06
    this.synth.volume(0.6, now)
    this.synth.door(0.06, now, 0.01)
    if (this.night) {
      const bar = (60 / this.night.score.bpm) * 4
      this.dropAt = this.nextAt + bar
      this.synth.riser(this.nextAt + bar * 0.25, bar * 0.75)
      this.synth.door(0.42, this.nextAt + bar * 0.4, bar * 0.35)
    }
    clearInterval(this.timer)
    this.timer = setInterval(() => this.schedule(), 30)
    this.schedule()
  }

  close() {
    if (!this.snap.sound) return
    clearInterval(this.timer)
    const ctx = this.ctx
    this.synth?.volume(0, this.clock(), 0.04)
    setTimeout(() => !this.snap.sound && ctx?.suspend(), 250)
    this.tell({ sound: false })
    this.dropAt = Infinity
    this.marks = []
    this.last = {}
    this.nextAt = this.clock()
  }

  /** One note for a typed character. */
  key(char: string) {
    const at = this.clock() + 0.01
    this.marks.push({ at, kind: 'kick', step: this.shown })
    if (this.snap.sound && this.night) this.synth?.play({ kind: 'key', note: this.night.score.root + keyNote(char), length: 0.4 }, at, this.night.score)
  }

  bend(x: number | null) {
    if (this.snap.sound) this.synth?.bend(x, this.clock())
  }

  private schedule() {
    const now = this.clock()
    // After a pause (another tab, a slow phone) pick the beat up from here instead of catching up.
    if (this.nextAt < now - 0.3) this.nextAt = now + 0.02
    while (this.night && this.nextAt < now + AHEAD) {
      if (this.next && this.step % 8 === 0 && this.dropAt === Infinity) this.bringIn(this.nextAt)
      if (this.nextAt >= this.dropAt - 0.005) {
        this.synth?.door(this.mood === 'street' ? 0.12 : 1, this.nextAt, 0.012)
        this.synth?.volume(0.9, this.nextAt, 0.012)
        this.marks.push({ at: this.nextAt, kind: 'drop', step: 0 })
        this.dropAt = Infinity
        this.step = 0
        this.bar = 0
      }
      const { score } = this.night!
      this.playStep(score, this.nextAt)
      this.nextAt += stepLength(score, this.step)
      this.step = (this.step + 1) % 16
      if (this.step === 0) this.bar++
    }
  }

  private playStep(score: Score, at: number) {
    const { step, bar } = this
    const hit = (h: Hit) => {
      if (this.snap.sound) this.synth?.play(h, at, score)
      this.marks.push({ at, kind: h.kind, step })
    }
    const len = 60 / score.bpm / 4
    const phrase = bar % 8
    // Eight bars to a phrase, moving down and back up; the kick drops out just before it turns over.
    const shift = [0, 0, 0, 0, -4, -4, -2, -2][phrase]
    this.marks.push({ at, kind: 'step', step, shift })
    const fill = phrase === 7 && step >= 12
    const drums = this.mood !== 'break' || this.solist !== null
    if (drums && score.kick.includes(step) && !fill) hit({ kind: 'kick' })
    if (drums && score.snare.includes(step)) hit({ kind: 'snare' })
    if (fill && step % 2 === 1) hit({ kind: 'snare' })
    if (score.hat.includes(step)) hit({ kind: step % 4 === 2 ? 'open' : 'hat' })
    if (drums && phrase === 0 && step === 0) hit({ kind: 'crash' })
    const bass = score.bass[step]
    if (bass !== null) {
      const rest = score.bass.findIndex((n, i) => i > step && n !== null)
      const room = (rest < 0 ? 16 : rest) - step
      hit({ kind: 'bass', note: score.root + shift + bass, length: len * Math.min(room, score.bassKind === 'reese' ? 5 : 2.4) })
    }
    const lead = score.lead[step]
    // The hook sits out every other pair of bars, so it stays welcome.
    if (lead !== null && (phrase % 4 >= 2 || !drums)) hit({ kind: 'lead', note: score.root + shift + lead, length: len * 1.6 })
  }

  /** Where the music is right now, for the picture. */
  beat(): Beat {
    this.schedule()
    // Bluetooth speakers run late; the picture waits for them.
    const now = this.clock() - (this.snap.sound ? (this.ctx?.outputLatency ?? 0) : 0)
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
      open: this.dropAt < Infinity ? 0 : this.mood === 'street' ? 0.25 : this.snap.sound ? 1 : 0.55,
    }
  }
}

/** One per visit: it carries on playing while the visitor moves between pages. */
export const conductor = new Conductor()
