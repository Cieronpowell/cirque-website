import { describe, expect, it } from 'vitest'

import { beatFrom, beatLink, billFor, breakages, NO_DAMAGE, nextStage, runningTotal, type Damage } from '@/designs/whats-the-damage/lib/bill'
import { damageEvents } from '@/designs/whats-the-damage/lib/events'
import { shatterPane } from '@/designs/whats-the-damage/lib/glass'
import { layoutFor, setRow } from '@/designs/whats-the-damage/lib/layout'
import letters from '@/designs/whats-the-damage/lib/letters.json'
import { aimFor, launch, MAX_PULL, pullStrength, rebound, stepBall, type Ball } from '@/designs/whats-the-damage/lib/swing'
import type { Event } from '@/payload-types'

const wrecked: Damage = { letters: ['C', 'I'], bulbs: 1, panes: 3, bricks: 200, swings: 9, hardest: 0.8, seconds: 40 }
const area = (shape: number[][]) => Math.abs(shape.reduce((s, [x, y], i) => s + x * shape[(i + 1) % shape.length][1] - shape[(i + 1) % shape.length][0] * y, 0) / 2)

describe('the bill', () => {
  it('charges for what broke, how hard and how fast', () => {
    const { lines, total } = billFor(wrecked)
    expect(lines).toEqual([
      { label: '2 × sign letters, hand painted', amount: 2900 },
      { label: '1 × light bulb', amount: 18 },
      { label: '3 × panes of glass', amount: 2040 },
      { label: '200 × bricks', amount: 8400 },
      { label: 'Excessive force', amount: 2000 },
      { label: 'No warning given', amount: 3000 },
    ])
    expect(total).toBe(18358)
  })

  it('is empty when nothing is broken', () => {
    expect(billFor(NO_DAMAGE)).toEqual({ lines: [], total: 0 })
  })

  it('stops charging for speed after a minute and a half, rather than giving money back', () => {
    expect(billFor({ ...wrecked, seconds: 500 }).lines.map((l) => l.label)).not.toContain('No warning given')
  })

  it('only ever counts up while playing', () => {
    expect(runningTotal(wrecked)).toBe(13358)
    expect(runningTotal({ ...wrecked, seconds: 80 })).toBe(13358)
    expect(breakages(wrecked)).toHaveLength(4)
  })

  it('reads a friend’s total back out of the link it was sent in', () => {
    const link = new URL(beatLink('https://cirquewhis.com', 18358))
    expect(beatFrom(link.searchParams.get('beat')!)).toBe(18358)
  })

  it.each([undefined, '', '0', '-5', '1e9', '999999', '12.5', '<script>', ['1', '2']])('ignores a made-up total: %s', (value) => {
    expect(beatFrom(value)).toBeNull()
  })

  it('goes sign, posters, wall, party, and skips the posters when nothing is on', () => {
    expect(nextStage('sign', 3)).toBe('cases')
    expect(nextStage('sign', 0)).toBe('wall')
    expect(nextStage('cases', 3)).toBe('wall')
    expect(nextStage('wall', 3)).toBe('inside')
    expect(nextStage('inside', 3)).toBe('inside')
  })
})

describe('the layout', () => {
  const read = (aspect: number) => {
    const { sign } = layoutFor(aspect, 3)
    const rows = [...new Set(sign.map((l) => l.y))].sort((a, b) => b - a)
    return rows.map((y) => sign.filter((l) => l.y === y).sort((a, b) => a.x - b.x).map((l) => l.char).join('')).join(' ')
  }
  it('spells The Cirque on two rows on phones and one on wide screens', () => {
    expect(read(390 / 844)).toBe('THE CIR QUE')
    expect(read(1440 / 900)).toBe('THE CIRQUE')
  })

  it.each([320 / 568, 390 / 664, 390 / 844, 768 / 1024, 1024 / 768, 1440 / 900, 2560 / 1080])('keeps the sign and posters in view at %f', (aspect) => {
    const { view, sign, cases, ball } = layoutFor(aspect, 3)
    const top = view.centreY + view.height / 2
    for (const l of sign) {
      expect(l.scaleY).toBeGreaterThan(1)
      expect(l.y + l.scaleY).toBeLessThan(top)
      expect(Math.abs(l.x)).toBeLessThan(view.width / 2)
      expect(l.x + letters[l.char].width * l.scaleX).toBeLessThan(view.width / 2)
    }
    expect(cases).toHaveLength(3)
    for (const c of cases) {
      expect(c.height).toBeGreaterThan(1)
      expect(c.y + c.height / 2).toBeLessThan(top)
      expect(Math.abs(c.x) + c.width / 2).toBeLessThan(view.width / 2)
    }
    expect(ball.y - ball.radius).toBeGreaterThan(0)
  })

  it('has a poster case for each event, up to three', () => {
    expect([0, 1, 2, 3, 9].map((n) => layoutFor(0.5, n).cases.length)).toEqual([0, 1, 2, 3, 3])
  })

  it('stretches a row to exactly the width asked for', () => {
    const row = setRow('QUE', 8, 0, 4)
    const last = row[2]
    expect(row[0].x).toBe(-4)
    expect(last.x + letters.E.width * last.scaleX).toBeCloseTo(4)
  })
})

describe('the broken letters', () => {
  it.each(Object.entries(letters))('%s breaks into solid pieces', (_, { pieces, bulbs, width }) => {
    expect(pieces.length).toBeGreaterThan(3)
    expect(bulbs.length).toBeGreaterThan(5)
    for (const [outline] of pieces) {
      expect(outline.length % 3).toBe(0)
      expect(outline.length / 3).toBeGreaterThanOrEqual(3)
      for (let i = 0; i < outline.length; i += 3) expect(outline[i]).toBeLessThanOrEqual(width + 0.001)
    }
  })
})

describe('the ball', () => {
  const rest = { x: 0, y: 2, z: 3 }
  const reach = { halfWidth: 4, top: 14 }
  const still: Ball = { at: rest, speed: { x: 0, y: 0, z: 0 }, flying: false }

  it('goes the opposite way to the pull, further for a bigger one', () => {
    const small = aimFor(1, -1, rest, reach)
    const big = aimFor(2, -2, rest, reach)
    expect(small.x).toBeLessThan(0)
    expect(small.y).toBeGreaterThan(rest.y)
    expect(big.y).toBeGreaterThan(small.y)
    expect(big.x).toBeLessThan(small.x)
  })

  it('never aims off the wall', () => {
    const { x, y } = aimFor(-90, 90, rest, reach)
    expect(x).toBeLessThanOrEqual(reach.halfWidth)
    expect(y).toBeGreaterThan(0)
    expect(pullStrength(0, MAX_PULL * 5)).toBe(1)
  })

  it('reaches what it was aimed at, sooner when pulled harder', () => {
    const target = { x: 2, y: 9, z: 0.5 }
    const flight = (strength: number) => {
      let ball = launch(still, target, strength)
      let time = 0
      for (; ball.at.z > target.z && time < 2; time += 0.001) ball = stepBall(ball, rest, 0.001)
      expect(ball.at.x).toBeCloseTo(target.x, 1)
      expect(ball.at.y).toBeCloseTo(target.y, 1)
      return time
    }
    expect(flight(1)).toBeLessThan(flight(0.2))
  })

  it('bounces back into the room and settles', () => {
    let ball = rebound(launch(still, { x: 2, y: 9, z: 0.5 }, 1))
    expect(ball.speed.z).toBeGreaterThan(0)
    expect(ball.flying).toBe(false)
    for (let i = 0; i < 900; i++) ball = stepBall(ball, rest, 1 / 60)
    expect(ball.at.x).toBeCloseTo(rest.x, 2)
    expect(ball.at.y).toBeCloseTo(rest.y, 2)
    expect(ball.at.z).toBeCloseTo(rest.z, 2)
  })
})

describe('the glass', () => {
  const pane = { x: 1, y: 5, width: 7, height: 4 }
  it.each([
    ['the middle', { x: 1, y: 5 }],
    ['a corner', { x: -2.4, y: 6.9 }],
  ])('breaks into shards that make up the whole pane when hit in %s', (_, hit) => {
    let seed = 3
    const shards = shatterPane(pane, hit, () => (seed = (seed * 16807) % 2147483647) / 2147483647)
    expect(shards.length).toBeGreaterThan(8)
    expect(shards.reduce((sum, s) => sum + area(s), 0)).toBeCloseTo(28, 5)
  })

  it('still breaks if somehow hit from miles away', () => {
    expect(shatterPane(pane, { x: 500, y: 500 })).toHaveLength(16)
  })
})

describe('the posters', () => {
  const event = { id: 1, title: 'New Year', slug: 'nye', date: '2027-01-01T06:00:00.000Z', city: 'Whistler, BC' } as unknown as Event
  it('sends the browser only what a poster shows, in Whistler time', () => {
    expect(damageEvents([event])).toEqual([
      { title: 'New Year', href: '/events/nye', weekday: 'THU', day: '31', month: 'DEC', place: 'Whistler, BC', image: null },
    ])
  })
  it('shows three at most', () => {
    expect(damageEvents(Array(5).fill(event))).toHaveLength(3)
  })
})
