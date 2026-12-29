import type { Bass, Score } from '@/lib/ring/score'

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export type Hit =
  | { kind: 'kick' | 'snare' | 'hat' | 'open' | 'crash' }
  | { kind: 'bass' | 'lead' | 'key'; note: number; length: number }

/** The instruments and the speakers. Everything is synthesised, so there are no audio files. */
export class Synth {
  private ctx: BaseAudioContext
  private drums: GainNode
  private tune: GainNode
  private send: GainNode
  private wall: BiquadFilterNode[]
  private bender: BiquadFilterNode
  private out: GainNode
  private noise: AudioBuffer

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx
    const gain = (v: number, to: AudioNode) => {
      const g = ctx.createGain()
      g.gain.value = v
      g.connect(to)
      return g
    }
    this.out = gain(0, ctx.destination)
    const glue = ctx.createDynamicsCompressor()
    glue.threshold.value = -14
    glue.ratio.value = 4
    glue.attack.value = 0.004
    glue.release.value = 0.16
    // A soft ceiling, so loud moments round off instead of crackling.
    const ceiling = ctx.createWaveShaper()
    ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.6) / Math.tanh(1.6))
    glue.connect(ceiling).connect(this.out)
    // Two low-pass filters in a row: the wall between the street and the room.
    this.wall = [0.6, 0.9].map((q) => {
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 130
      f.Q.value = q
      return f
    })
    this.wall[0].connect(this.wall[1]).connect(glue)
    this.bender = ctx.createBiquadFilter()
    this.bender.type = 'peaking'
    this.bender.Q.value = 2.5
    this.bender.gain.value = 0
    this.bender.connect(this.wall[0])
    this.drums = gain(0.9, this.bender)
    this.tune = gain(0.8, this.bender)

    const rate = ctx.sampleRate
    this.noise = ctx.createBuffer(1, rate, rate)
    const n = this.noise.getChannelData(0)
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1

    // The room: two seconds of fading noise, a little different in each ear.
    const room = ctx.createConvolver()
    const tail = ctx.createBuffer(2, rate * 2, rate)
    for (let ch = 0; ch < 2; ch++) {
      const d = tail.getChannelData(ch)
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2
    }
    room.buffer = tail
    room.connect(gain(0.55, this.bender))
    this.send = gain(1, room)
    // An echo three steps behind, for the hook.
    const echo = ctx.createDelay(1)
    echo.delayTime.value = 0.34
    const again = gain(0.38, echo)
    echo.connect(again)
    echo.connect(this.send)
    this.echo = echo
  }
  private echo: DelayNode

  volume(to: number, at: number, over = 0.05) {
    this.out.gain.setTargetAtTime(to, at, over)
  }

  /** How open the door is, 0 (bass through the wall) to 1 (inside). */
  door(open: number, at: number, over: number) {
    const cutoff = 130 * (18000 / 130) ** open
    for (const f of this.wall) {
      f.frequency.cancelScheduledValues(at)
      f.frequency.setTargetAtTime(cutoff, at, over)
    }
  }

  /** A sweep the visitor's finger pushes through the sound; 0 to 1 across, or null to let go. */
  bend(x: number | null, at: number) {
    if (x !== null) this.bender.frequency.setTargetAtTime(160 * 40 ** x, at, 0.03)
    this.bender.gain.setTargetAtTime(x === null ? 0 : 13, at, 0.06)
  }

  setEcho(seconds: number, at: number) {
    this.echo.delayTime.setTargetAtTime(seconds, at, 0.02)
  }

  private env(to: AudioNode, at: number, peak: number, attack: number, decay: number) {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(peak, at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay)
    g.connect(to)
    return g
  }

  private osc(type: OscillatorType, freq: number, at: number, stop: number, to: AudioNode, detune = 0) {
    const o = this.ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(freq, at)
    o.detune.setValueAtTime(detune, at)
    o.connect(to)
    o.start(at)
    o.stop(stop)
    return o
  }

  private hiss(at: number, length: number, type: BiquadFilterType, freq: number, q: number, to: AudioNode) {
    const s = this.ctx.createBufferSource()
    s.buffer = this.noise
    s.loop = true
    const f = this.ctx.createBiquadFilter()
    f.type = type
    f.frequency.setValueAtTime(freq, at)
    f.Q.setValueAtTime(q, at)
    s.connect(f).connect(to)
    s.start(at, Math.random() * 0.9)
    s.stop(at + length)
    return f
  }

  play(hit: Hit, at: number, score: Score) {
    switch (hit.kind) {
      case 'kick': {
        const hard = score.style === 'hard' || score.style === 'techno'
        const decay = hard ? 0.34 : 0.26
        const o = this.osc('sine', hard ? 210 : 165, at, at + decay + 0.05, this.env(this.drums, at, 0.72, 0.002, decay))
        o.frequency.exponentialRampToValueAtTime(48, at + (hard ? 0.09 : 0.07))
        this.hiss(at, 0.02, 'highpass', 2500, 0.7, this.env(this.drums, at, 0.3, 0.001, 0.014))
        // Everything tuneful ducks under the kick, which is what makes it pump.
        this.tune.gain.setTargetAtTime(0.22, at, 0.006)
        this.tune.gain.setTargetAtTime(0.8, at + 0.07, 0.07)
        break
      }
      case 'snare': {
        const dnb = score.style === 'dnb'
        const e = this.env(this.drums, at, dnb ? 0.95 : 0.8, 0.001, dnb ? 0.2 : 0.15)
        e.connect(this.send)
        this.hiss(at, 0.26, 'bandpass', dnb ? 2200 : 1600, 0.7, e)
        if (dnb) this.osc('triangle', 195, at, at + 0.13, this.env(this.drums, at, 0.45, 0.001, 0.11))
        else for (const late of [0.011, 0.023]) this.hiss(at + late, 0.03, 'bandpass', 1700, 1.1, this.env(this.drums, at + late, 0.35, 0.001, 0.02))
        break
      }
      case 'hat':
        this.hiss(at, 0.06, 'highpass', 8800, 0.8, this.env(this.drums, at, 0.34, 0.001, 0.04))
        break
      case 'open':
        this.hiss(at, 0.25, 'highpass', 7600, 0.8, this.env(this.drums, at, 0.4, 0.002, 0.14))
        break
      case 'crash': {
        const e = this.env(this.drums, at, 0.3, 0.002, 1.6)
        e.connect(this.send)
        this.hiss(at, 1.7, 'highpass', 4200, 0.5, e)
        break
      }
      case 'bass':
        this.bass(score.bassKind, hit.note, at, hit.length)
        break
      case 'lead': {
        const f = this.ctx.createBiquadFilter()
        f.type = 'lowpass'
        f.Q.value = 5
        f.frequency.setValueAtTime(3400, at)
        f.frequency.exponentialRampToValueAtTime(500, at + hit.length * 1.4)
        const e = this.env(this.tune, at, 0.3, 0.004, hit.length * 1.5)
        e.connect(this.echo)
        f.connect(e)
        // A minor chord, played as one stab.
        for (const [semi, cents] of [[0, -9], [0, 8], [3, -5], [7, 6], [10, 0]]) {
          this.osc(score.style === 'garage' ? 'square' : 'sawtooth', hz(hit.note + 24 + semi), at, at + hit.length * 1.6, f, cents)
        }
        break
      }
      case 'key': {
        const e = this.env(this.tune, at, 0.32, 0.004, 0.5)
        e.connect(this.echo)
        this.osc('triangle', hz(hit.note + 12), at, at + 0.55, e)
        this.osc('sine', hz(hit.note + 24), at, at + 0.55, e)
        break
      }
    }
  }

  private bass(kind: Bass, note: number, at: number, length: number) {
    const end = at + length
    const sub = this.env(this.tune, at, kind === 'rolling' ? 0.36 : 0.46, 0.006, length)
    this.osc('sine', hz(note), at, end + 0.02, sub)
    const f = this.ctx.createBiquadFilter()
    f.type = 'lowpass'
    const body = this.env(this.tune, at, kind === 'reese' ? 0.5 : 0.42, 0.006, length)
    f.connect(body)
    if (kind === 'wobble') {
      f.Q.value = 9
      f.frequency.setValueAtTime(220, at)
      f.frequency.exponentialRampToValueAtTime(1500, at + length * 0.35)
      f.frequency.exponentialRampToValueAtTime(180, end)
    } else {
      f.Q.value = kind === 'rolling' ? 4 : 2
      f.frequency.setValueAtTime(kind === 'reese' ? 520 : 1100, at)
      f.frequency.exponentialRampToValueAtTime(kind === 'reese' ? 900 : 190, end)
    }
    const wide = kind === 'reese' ? 18 : 7
    this.osc('sawtooth', hz(note + 12), at, end + 0.02, f, -wide)
    this.osc(kind === 'wobble' ? 'square' : 'sawtooth', hz(note + 12), at, end + 0.02, f, wide)
  }

  /** Noise rising into the drop, while the door swings open. */
  riser(at: number, length: number) {
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.22, at + length)
    g.gain.setTargetAtTime(0, at + length, 0.02)
    g.connect(this.tune)
    this.hiss(at, length + 0.1, 'bandpass', 400, 1.6, g).frequency.exponentialRampToValueAtTime(7000, at + length)
  }
}
