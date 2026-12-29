import { describe, expect, it } from 'vitest'

import { figureFor, hash, settledGrains, waveAt } from '@/designs/the-ring/lib/figure'

const names = Array.from({ length: 300 }, (_, i) => `night-${i}`)

describe('figures', () => {
  it('give the same name the same figure every time, and different names different ones', () => {
    expect(figureFor('nye')).toEqual(figureFor('nye'))
    expect(new Set(names.map((n) => JSON.stringify(figureFor(n)))).size).toBe(names.length)
    expect(hash('a')).not.toBe(hash('b'))
  })

  it('stay within what the shader can draw', () => {
    for (const f of names.map(figureFor)) {
      expect(Number.isInteger(f.folds)).toBe(true)
      expect(f.folds).toBeGreaterThanOrEqual(4)
      // The shader's loop stops at 8 waves.
      expect(f.folds).toBeLessThanOrEqual(8)
      expect(f.k2).toBeGreaterThan(f.k1)
    }
  })

  it('look the same after a turn of one fold', () => {
    const f = figureFor('nye')
    const t = Math.PI / f.folds
    const [x, y] = [0.3, 0.52]
    expect(waveAt(f, x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t))).toBeCloseTo(waveAt(f, x, y), 8)
  })

  it('leave the sand on the still lines, inside the rim', () => {
    const f = figureFor('nye')
    const grains = settledGrains(f, 2000)
    expect(grains).toHaveLength(2000)
    const mean = grains.reduce((sum, [x, y]) => sum + Math.abs(waveAt(f, x, y)), 0) / grains.length
    expect(mean).toBeLessThan(0.03)
    expect(grains.every(([x, y]) => Math.hypot(x, y) <= 1)).toBe(true)
  })
})
