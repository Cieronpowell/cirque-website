import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { Conductor } from '@/designs/the-ring/conductor'
import { figureFor } from '@/designs/the-ring/lib/figure'
import type { Night } from '@/designs/the-ring/lib/night'
import { scoreFor } from '@/designs/the-ring/lib/score'

const night = (id: string, genre = 'Techno'): Night => ({ id, title: id, figure: figureFor(id), score: scoreFor(id, [genre]) })
const bar = (n: Night) => (60 / n.score.bpm) * 4

/** Runs the picture at 50 frames a second and returns the last beat. */
function run(c: Conductor, seconds: number, each: (b: ReturnType<Conductor['beat']>) => void = () => undefined) {
  let b = c.beat()
  for (let i = 0; i < seconds * 50; i++) {
    vi.advanceTimersByTime(20)
    each((b = c.beat()))
  }
  return b
}

const silent = vi.fn()

describe('Conductor', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['performance'] })
    vi.stubGlobal('AudioContext', silent)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('keeps the beat without touching the speakers', () => {
    const c = new Conductor()
    const n = night('a')
    c.play(n)
    const steps = new Set<number>()
    run(c, bar(n) * 1.2, (b) => steps.add(b.step))
    expect(steps.size).toBe(16)
    expect(silent).not.toHaveBeenCalled()
  })

  it('brings the next night in within half a bar', () => {
    const c = new Conductor()
    c.play(night('a'))
    run(c, 1)
    c.play(night('b', 'Drum & Bass'))
    expect(c.snapshot()?.id).toBe('b')
    // Half a bar at 144 BPM is 0.84 seconds.
    expect(run(c, 1).drop).toBeLessThan(1)
  })

  it('goes back to the page after showing a DJ', () => {
    const c = new Conductor()
    c.play(night('page'))
    c.solo(night('dj'))
    c.play(night('next page'))
    expect(c.snapshot()?.id).toBe('dj')
    c.solo(null)
    expect(c.snapshot()?.id).toBe('next page')
  })

  it('leaves the drums out in a breakdown', () => {
    const c = new Conductor()
    c.setMood('break')
    c.play(night('a'))
    const b = run(c, 3)
    expect(b.kick).toBeGreaterThan(3)
    expect(b.lead).toBeLessThan(3)
  })

  it('shakes the sand for a typed letter', () => {
    const c = new Conductor()
    c.setMood('break')
    c.play(night('a'))
    expect(run(c, 1).kick).toBeGreaterThan(1)
    c.tap()
    expect(c.beat().kick).toBeLessThan(0.1)
  })
})
