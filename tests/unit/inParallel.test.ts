import { describe, expect, it } from 'vitest'

import { inParallel } from '@/seed/sample/inParallel'

const tick = () => new Promise((r) => setTimeout(r, 1))

describe('inParallel', () => {
  it('does every item once, never more than the limit at a time', async () => {
    const done: number[] = []
    let running = 0
    let most = 0
    const items = Array.from({ length: 25 }, (_, i) => i)
    await inParallel(
      items,
      async (i) => {
        most = Math.max(most, ++running)
        await tick()
        running--
        done.push(i)
      },
      4,
    )
    expect(done.sort((a, b) => a - b)).toEqual(items)
    expect(most).toBe(4)
  })

  it('copes with an empty list', async () => {
    await expect(inParallel([], tick)).resolves.toBeUndefined()
  })

  it('stops starting new items after a failure, lets running ones finish, and throws the first error', async () => {
    const started: number[] = []
    let finished = 0
    const run = inParallel(
      [0, 1, 2, 3, 4, 5],
      async (i) => {
        started.push(i)
        if (i === 0) throw new Error('no room')
        await tick()
        finished++
      },
      2,
    )
    await expect(run).rejects.toThrow('no room')
    expect(started).toEqual([0, 1])
    expect(finished).toBe(1)
  })
})
