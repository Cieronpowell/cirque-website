import { render, screen } from '@testing-library/react'
import Link from 'next/link'
import { describe, expect, it } from 'vitest'

import { NightStage } from '@/designs/last-light/NightStage'
import { photoDrift, signMatrix, signOpacity } from '@/designs/last-light/project'
import { GRID, groundAt, SIZE, TALLER, unpackTerrain, wayDown } from '@/designs/last-light/scene/terrain'
import { chapterAt, clockAt, progressAt, stillAt, strollDistance, strollStops, track } from '@/designs/last-light/timeline'
import { formatEventTime } from '@/lib/format'

describe('the clock', () => {
  it('runs from last light to first chair, never backwards', () => {
    expect(clockAt(0)).toBe('4:12 PM')
    expect(clockAt(5.95)).toBe('8:30 AM')
    const minutes = Array.from({ length: 121 }, (_, i) => {
      const [, h, m, half] = /(\d+):(\d+) (AM|PM)/.exec(clockAt(i / 20))!
      const of = ((Number(h) % 12) + (half === 'PM' ? 12 : 0)) * 60 + Number(m)
      return of < 16 * 60 ? of + 24 * 60 : of
    })
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b))
  })
  it('passes midnight as 12, not 0', () => {
    expect(clockAt(3.05)).toMatch(/^12:\d\d AM$/)
  })
})

describe('scrolling', () => {
  const spans = [
    { top: 0, height: 1000 },
    { top: 1000, height: 500 },
    { top: 1500, height: 2000 },
  ]
  it('gives the chapter and how far through it you are', () => {
    expect(progressAt(-40, spans)).toBe(0)
    expect(progressAt(500, spans)).toBeCloseTo(0.5)
    expect(progressAt(1000, spans)).toBe(1)
    expect(progressAt(1250, spans)).toBeCloseTo(1.5)
    expect(progressAt(99999, spans)).toBeLessThan(3)
    expect(progressAt(10, [])).toBe(0)
  })
  it('names the chapter, even past the end', () => {
    expect(chapterAt(1.9).id).toBe('village')
    expect(chapterAt(6).id).toBe('first-chair')
  })
  it('holds the first and last value outside its stops', () => {
    expect(track(-1, [[0, 5], [1, 9]])).toBe(5)
    expect(track(2, [[0, 5], [1, 9]])).toBe(9)
    expect(track(0.5, [[0, 5], [1, 9]])).toBe(7)
  })
})

describe('walking through the village', () => {
  const signs = [11, 20.5, 30, 39.5]
  it('always moves forward, and is a few metres short of each sign when it stops to read', () => {
    let before = -1
    for (let p = 0; p <= 1; p += 0.01) {
      const m = strollDistance(p, signs, 45)
      expect(m).toBeGreaterThanOrEqual(before)
      before = m
    }
    strollStops(4).forEach((p, i) => expect(signs[i] - strollDistance(p, signs, 45)).toBeCloseTo(4.4, 1))
    expect(strollDistance(1, signs, 45)).toBe(45)
  })
  it('still gets to the door when there are no events', () => {
    expect(strollDistance(0.5, [], 20)).toBe(10)
  })
  it('stands still at one sign or one resident at a time when motion is paused', () => {
    expect(new Set(Array.from({ length: 100 }, (_, i) => stillAt(1 + i / 100, 4, 3))).size).toBe(4)
    expect(new Set(Array.from({ length: 100 }, (_, i) => stillAt(3 + i / 100, 4, 3))).size).toBe(3)
    expect(stillAt(1.5, 0, 0)).toBeCloseTo(1.4)
  })
})

describe('hanging a sign in the scene', () => {
  // A camera at the origin looking down -z, 90 degrees tall and wide.
  const near = 0.1
  const far = 100
  const projection = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]
  const place = (matrix: string, x: number, y: number) => {
    const m = matrix.slice(9, -1).split(',').map(Number)
    const w = m[3] * x + m[7] * y + m[15]
    return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w]
  }
  const element = { width: 100, height: 200, metres: 1 }
  const screenSize = { width: 800, height: 800 }

  it('puts it in the middle of the screen, at the right size', () => {
    const m = signMatrix(projection, { x: 0, y: 0, z: -4, turn: 0 }, element, screenSize)!
    expect(place(m, 50, 100)).toEqual([expect.closeTo(400, 1), expect.closeTo(400, 1)])
    // One metre, four metres away, on a screen that shows eight metres across.
    expect(place(m, 100, 0)[0] - place(m, 0, 0)[0]).toBeCloseTo(100, 1)
    // Down the element is down the screen.
    expect(place(m, 0, 200)[1]).toBeGreaterThan(place(m, 0, 0)[1])
  })
  it('makes the far edge of a turned sign smaller', () => {
    const m = signMatrix(projection, { x: 0, y: 0, z: -4, turn: 0.5 }, element, screenSize)!
    const left = place(m, 0, 200)[1] - place(m, 0, 0)[1]
    const right = place(m, 100, 200)[1] - place(m, 100, 0)[1]
    expect(left).not.toBeCloseTo(right, 0)
  })
  it('is gone once it is behind you', () => {
    expect(signMatrix(projection, { x: 0, y: 0, z: 3, turn: 0 }, element, screenSize)).toBeNull()
    expect(signOpacity(4.4)).toBe(1)
    expect(signOpacity(0.5)).toBe(0)
    expect(signOpacity(30)).toBe(0)
  })
  it('lets every photo rise from below the screen to above it', () => {
    for (let i = 0; i < 5; i++) {
      const shown = Array.from({ length: 101 }, (_, k) => photoDrift(i, 5, k / 100)).filter((d) => d.shown)
      expect(shown[0].y).toBeGreaterThan(0.8)
      expect(shown.at(-1)!.y).toBeLessThan(-0.8)
    }
  })
})

describe('the mountains', () => {
  const n = 4
  const pack = (rows: number[][]) => {
    const steps = rows.flatMap((row, r) => row.map((v, c) => (c ? v - row[c - 1] : v - (r ? rows[r - 1][0] : 0)) / 2))
    const zigzag = steps.map((s) => (s << 1) ^ (s >> 31))
    return Uint8Array.from([...zigzag.map((z) => z & 255), ...zigzag.map((z) => z >> 8), 6, 250, 1, 1, 0, 0, 0, 2])
  }
  it('unpacks heights and ridge angles', () => {
    const rows = [
      [600, 1200, 2180, 640],
      [700, 700, 698, 2000],
      [10, 12, 8, 2868],
      [0, 0, 0, 0],
    ]
    const land = unpackTerrain(pack(rows), n)
    expect([...land.heights]).toEqual(rows.flat())
    expect([...land.sunset]).toEqual([6, 0, 1, 2])
    expect([...land.dawn]).toEqual([0, 0, 0, 2])
  })
  it('refuses a file of the wrong size', () => {
    expect(() => unpackTerrain(new Uint8Array(10))).toThrow(/elevation/i)
  })
  it('finds the ground, and the way down it', () => {
    // A slope that falls steadily to the east.
    const heights = new Float32Array(GRID * GRID).map((_, i) => 2600 - ((i % GRID) / (GRID - 1)) * 2600)
    const land = { heights, sunset: new Uint8Array(), dawn: new Uint8Array() }
    expect(groundAt(land, 0, 0)).toBeCloseTo(1.3 * TALLER, 2)
    expect(groundAt(land, -SIZE, 0)).toBeCloseTo(2.6 * TALLER, 2)
    const path = wayDown(land, -5, 0)
    expect(path.at(-1)![0]).toBeGreaterThan(-5)
    expect(path.every((p, i) => !i || p[1] <= path[i - 1][1])).toBe(true)
  })
})

describe('NightStage', () => {
  it('leaves the page as it is when the browser has no WebGL', () => {
    const { container } = render(
      <NightStage acts={[]} signs={0}>
        <section data-chapter="last-light">
          <Link href="/events/x">Get tickets</Link>
        </section>
      </NightStage>,
    )
    expect(screen.getByRole('link', { name: 'Get tickets' })).toBeTruthy()
    expect(container.querySelector('.night')!.hasAttribute('data-scene')).toBe(false)
    expect(screen.queryByTestId('night-clock')).toBeNull()
  })
})

it('formatEventTime is short, and in Whistler time', () => {
  expect(formatEventTime('2027-01-16T05:00:00.000Z')).toBe('10 PM')
  expect(formatEventTime('2027-01-16T04:30:00.000Z')).toBe('9:30 PM')
})
