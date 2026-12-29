import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Conductor } from '@/components/ring/conductor'
import { figureFor } from '@/lib/ring/figure'
import type { Night } from '@/lib/ring/night'
import { scoreFor } from '@/lib/ring/score'

const night = (id: string, genre = 'Techno'): Night => ({ id, title: id, figure: figureFor(id), score: scoreFor(id, [genre]) })
const bar = (n: Night) => (60 / n.score.bpm) * 4

/** Stands in for the speakers: any node, any setting, on a clock the test moves. */
class FakeAudio {
  static made: FakeAudio[] = []
  sampleRate = 100
  destination = {}
  resumed = 0
  suspended = 0
  private born = performance.now()
  constructor() {
    FakeAudio.made.push(this)
  }
  get currentTime() {
    return (performance.now() - this.born) / 1000
  }
  resume = async () => void this.resumed++
  suspend = async () => void this.suspended++
  createBuffer = (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) })
}
const param = () => new Proxy({ value: 0 }, { get: (t, k) => (k === 'value' ? t.value : () => undefined) })
for (const kind of ['Gain', 'BiquadFilter', 'DynamicsCompressor', 'Convolver', 'Delay', 'Oscillator', 'BufferSource', 'WaveShaper']) {
  Object.assign(FakeAudio.prototype, {
    [`create${kind}`]: () => {
      const params: Record<string, unknown> = {}
      const node: object = new Proxy(params, {
        get: (t, k: string) => (k === 'connect' ? (to: unknown) => to : k === 'start' || k === 'stop' ? () => undefined : (t[k] ??= param())),
      })
      return node
    },
  })
}

/** Runs the picture at 50 frames a second and returns the last beat. */
function run(c: Conductor, seconds: number, each: (b: ReturnType<Conductor['beat']>) => void = () => undefined) {
  let b = c.beat()
  for (let i = 0; i < seconds * 50; i++) {
    vi.advanceTimersByTime(20)
    each((b = c.beat()))
  }
  return b
}

describe('Conductor', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.stubGlobal('AudioContext', FakeAudio)
    FakeAudio.made = []
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('keeps the beat in silence, without touching the speakers', () => {
    const c = new Conductor()
    const n = night('a')
    c.play(n)
    const steps = new Set<number>()
    run(c, bar(n) * 1.2, (b) => steps.add(b.step))
    expect(steps.size).toBe(16)
    expect(FakeAudio.made).toHaveLength(0)
    expect(c.snapshot().sound).toBe(false)
  })

  it('opens the doors one bar after the tap', async () => {
    const c = new Conductor()
    const n = night('a')
    c.play(n)
    await c.open()
    expect(c.snapshot().sound).toBe(true)
    expect(run(c, bar(n) * 0.8).open).toBe(0)
    const inside = run(c, bar(n) * 0.4)
    expect(inside.open).toBe(1)
    expect(inside.drop).toBeLessThan(bar(n) * 0.4)
  })

  it('brings the next night in within half a bar', () => {
    const c = new Conductor()
    c.play(night('a'))
    run(c, 1)
    c.play(night('b', 'Drum & Bass'))
    expect(c.snapshot().night?.id).toBe('b')
    // Half a bar at 144 BPM is 0.84 seconds.
    expect(run(c, 1).drop).toBeLessThan(1)
  })

  it('goes back to the page after playing a DJ', () => {
    const c = new Conductor()
    c.play(night('page'))
    c.solo(night('dj'))
    c.play(night('next page'))
    expect(c.snapshot().night?.id).toBe('dj')
    c.solo(null)
    expect(c.snapshot().night?.id).toBe('next page')
  })

  it('leaves the drums out in a breakdown', () => {
    const c = new Conductor()
    c.setMood('break')
    c.play(night('a'))
    const b = run(c, 3)
    expect(b.kick).toBeGreaterThan(3)
    expect(b.lead).toBeLessThan(3)
  })

  it('stops when asked, and starts again', async () => {
    const c = new Conductor()
    c.play(night('a'))
    await c.open()
    c.close()
    expect(c.snapshot().sound).toBe(false)
    vi.advanceTimersByTime(300)
    expect(FakeAudio.made[0].suspended).toBe(1)
    await c.open()
    expect(c.snapshot().sound).toBe(true)
    expect(FakeAudio.made).toHaveLength(1)
    c.close()
  })

  it('stays silent, and usable, when the browser has no sound', async () => {
    vi.stubGlobal('AudioContext', undefined)
    const c = new Conductor()
    c.play(night('a'))
    await c.open()
    expect(c.snapshot()).toMatchObject({ sound: false, opening: false })
  })
})
