/**
 * All the noise, made on the spot so there is nothing to download. The party plays behind the wall:
 * a dull thud at first, clearer with every hit, and wide open once the wall is down.
 */
export class Sound {
  private ctx: AudioContext | null = null
  private out!: GainNode
  private wall!: BiquadFilterNode
  private noise!: AudioBuffer
  private nextBeat = 0
  private beat = 0
  private timer: ReturnType<typeof setInterval> | undefined
  private open = 0

  get on() {
    return this.ctx !== null
  }

  start() {
    if (this.ctx) return
    const ctx = new AudioContext()
    this.ctx = ctx
    this.out = ctx.createGain()
    this.out.gain.value = 0.7
    const squash = ctx.createDynamicsCompressor()
    this.out.connect(squash).connect(ctx.destination)
    this.wall = ctx.createBiquadFilter()
    this.wall.type = 'lowpass'
    this.wall.Q.value = 0.8
    this.wall.connect(this.out)
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    this.openWall(this.open)
    this.nextBeat = ctx.currentTime + 0.05
    this.timer = setInterval(() => this.schedule(), 60)
  }

  stop() {
    clearInterval(this.timer)
    void this.ctx?.close()
    this.ctx = null
  }

  /** 0 is behind a thick wall, 1 is in the room. */
  openWall(amount: number) {
    this.open = amount
    if (this.ctx) this.wall.frequency.setTargetAtTime(110 * 130 ** amount, this.ctx.currentTime, 0.25)
  }

  private schedule() {
    const ctx = this.ctx!
    const step = 60 / 126 / 4
    // A tab left in the background falls behind; skip what was missed rather than playing it all at once.
    if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.02
    while (this.nextBeat < ctx.currentTime + 0.15) {
      const at = this.nextBeat
      const n = this.beat % 32
      if (n % 4 === 0) this.tone(this.wall, 150, 42, 0.32, 0.95, at)
      if (n % 4 === 2) this.hiss(this.wall, 9000, 0.05, 0.16, at)
      if (n % 8 === 4) this.hiss(this.wall, 1900, 0.13, 0.24, at)
      if (n % 4 !== 0) this.tone(this.wall, [55, 55, 65.4, 49][n >> 3], 0, 0.13, 0.32, at, 'sawtooth')
      if ([3, 6, 11, 14, 19, 22, 27].includes(n)) for (const f of [220, 261.6, 329.6]) this.tone(this.wall, f, 0, 0.16, 0.05, at, 'sawtooth')
      this.nextBeat += step
      this.beat++
    }
  }

  private tone(to: AudioNode, from: number, end: number, length: number, loud: number, at: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(from, at)
    if (end) o.frequency.exponentialRampToValueAtTime(end, at + length * 0.5)
    g.gain.setValueAtTime(loud, at)
    g.gain.exponentialRampToValueAtTime(0.001, at + length)
    o.connect(g).connect(to)
    o.start(at)
    o.stop(at + length)
  }

  private hiss(to: AudioNode, pitch: number, length: number, loud: number, at: number) {
    const ctx = this.ctx!
    const s = ctx.createBufferSource()
    const f = ctx.createBiquadFilter()
    const g = ctx.createGain()
    s.buffer = this.noise
    f.type = 'bandpass'
    f.frequency.value = pitch
    f.Q.value = 0.7
    g.gain.setValueAtTime(loud, at)
    g.gain.exponentialRampToValueAtTime(0.001, at + length)
    s.connect(f).connect(g).connect(to)
    s.start(at, Math.random() * 0.5, length)
  }

  hit(kind: 'sign' | 'glass' | 'wall', strength: number) {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.tone(this.out, 120, 30, 0.5, 0.9 * strength + 0.2, now)
    if (kind === 'wall') this.hiss(this.out, 320, 0.9, 0.9, now)
    else this.hiss(this.out, kind === 'glass' ? 6500 : 2600, 0.35, 0.8, now)
    // Pieces landing: a scatter of short, high rings.
    const pieces = kind === 'glass' ? 26 : 12
    for (let i = 0; i < pieces; i++) {
      const later = now + 0.03 + Math.random() ** 2 * (kind === 'glass' ? 0.9 : 1.2)
      if (kind === 'glass') this.tone(this.out, 2400 + Math.random() * 5200, 0, 0.12 + Math.random() * 0.2, 0.05, later)
      else this.hiss(this.out, (kind === 'wall' ? 240 : 1200) * (1 + Math.random()), 0.08, 0.3, later)
    }
  }
}
