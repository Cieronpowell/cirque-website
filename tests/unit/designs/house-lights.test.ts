import { describe, expect, it } from 'vitest'

import { arch, board, build, frame, halo, rays, star, stipple, tentStrings, type Mask } from '@/designs/house-lights/engine/formations'
import { chapters, distanceFor, frameFor, homeJourney, isSpelled, MAX_POSTERS, placeFor, poseAt, posterAngle, posterShot, progressAt, ROOM } from '@/designs/house-lights/engine/journey'
import { fitLines } from '@/designs/house-lights/engine/prints'
import { isSoftware, pacer, qualityFor } from '@/designs/house-lights/engine/quality'
import type { WorldData } from '@/designs/house-lights/engine/types'
import { worldEvent } from '@/designs/house-lights/worldEvent'

const night = (n: number) => ({ slug: `night-${n}`, title: `Night ${n}`, weekday: 'FRI', day: `0${n}`, month: 'JAN', where: 'The GLC', image: null })
const data = (events: number, residents = 1): WorldData => ({
  events: Array.from({ length: events }, (_, i) => night(i + 1)),
  residents: Array.from({ length: residents }, (_, i) => ({ slug: `dj-${i}`, name: `DJ ${i}`, image: null })),
  photos: [],
})

describe('the walk through the tent', () => {
  it('has a chapter per night after the first, which gets its date in lights', () => {
    expect(chapters(data(3))).toEqual(['door', 'room', 'next', 'poster-1', 'poster-2', 'booth', 'ball', 'crown'])
  })

  it('leaves out what there is nothing to show for', () => {
    expect(chapters(data(0, 0))).toEqual(['door', 'room', 'ball', 'crown'])
    expect(chapters(data(20)).filter((c) => c.startsWith('poster'))).toHaveLength(MAX_POSTERS - 1)
  })

  it('has a camera stop for every chapter, in order', () => {
    for (const d of [data(0, 0), data(1), data(5, 3)]) {
      const keys = homeJourney(d)
      const stops = keys.map((k) => k.at)
      expect(stops).toEqual([...stops].sort((a, b) => a - b))
      chapters(d).forEach((_, i) => expect(stops).toContain(i))
    }
  })

  it('starts outside a closed curtain and is inside an open one by the second chapter', () => {
    const keys = homeJourney(data(2))
    expect(poseAt(0, keys).state.curtain).toBe(0)
    expect(poseAt(0.5, keys).state.curtain).toBe(1)
    expect(poseAt(1, keys).state.curtain).toBe(1)
  })

  it('spells the next night without a leading zero', () => {
    expect(homeJourney(data(1)).map((k) => k.formation)).toContain('date:1|JAN')
  })

  it('moves smoothly between stops and holds at the ends', () => {
    const keys = homeJourney(data(3))
    const last = keys[keys.length - 1]
    expect(poseAt(-1, keys).shot).toEqual(keys[0].shot)
    expect(poseAt(99, keys).shot).toEqual(last.shot)
    for (let u = 0; u < last.at; u += 0.01) {
      const [a, b] = [poseAt(u, keys).shot, poseAt(u + 0.01, keys).shot]
      expect(Math.hypot(...a.target.map((v, i) => v - b.target[i]))).toBeLessThan(2.2)
    }
  })

  it('faces each poster square on, from inside the ring', () => {
    for (let i = 0; i < 5; i++) {
      const shot = posterShot(i, 5)
      expect(Math.hypot(shot.target[0], shot.target[2])).toBeCloseTo(ROOM.ring)
      // One step from the poster towards the camera is a step towards the middle.
      expect(Math.hypot(shot.target[0] + Math.sin(shot.yaw), shot.target[2] + Math.cos(shot.yaw))).toBeCloseTo(ROOM.ring - 1)
    }
    expect(posterAngle(1, 2)).toBeCloseTo((Math.PI * 2) / 5)
  })
})

describe('scrolling', () => {
  const stops = [
    { start: 0, end: 100, drift: 0.5 },
    { start: 200, end: 300, drift: 0 },
    { start: 400, end: 400, drift: 0 },
  ]
  it.each([
    [-50, 0],
    [0, 0],
    [50, 0.25],
    [100, 0.5],
    [150, 0.75],
    [200, 1],
    [280, 1],
    [350, 1.5],
    [400, 2],
    [9999, 2],
  ])('at %i pixels is at chapter %f', (y, u) => expect(progressAt(y, stops)).toBeCloseTo(u))

  it('stays at the start when the page has no chapters', () => expect(progressAt(500, [])).toBe(0))
})

describe('pages', () => {
  it.each([
    ['/events', 'word:EVENTS'],
    ['/djs', 'word:DJS'],
    ['/gallery', 'word:GALLERY'],
    ['/merch/', 'word:MERCH'],
    ['/about', 'word:WHISTLER'],
    ['/signup', 'star'],
    ['/events/night-2', 'date:2|JAN'],
    ['/events/some-old-night', 'tent'],
    ['/djs/dj-0', 'rays'],
    ['/tickets/order/abc', 'tent'],
  ])('%s shows %s', (path, formation) => expect(placeFor(path, data(3)).formation).toBe(formation))

  it('hides a printed title only when the bulbs say the same thing', () => {
    expect(isSpelled('Events')).toBe(true)
    expect(isSpelled('About the Cirque')).toBe(false)
    expect(isSpelled('Page not found')).toBe(false)
  })
})

describe('framing', () => {
  it.each([390 / 844, 320 / 640, 820 / 1180, 1440 / 900, 2560 / 1080])('fits every shot in its part of a %f screen', (aspect) => {
    const fov = aspect < 1 ? 64 : 50
    for (const { shot } of homeJourney(data(5, 3))) {
      const area = frameFor(shot.layout, aspect)
      const d = distanceFor(shot, area, aspect, fov)
      const tall = 2 * d * Math.tan((fov * Math.PI) / 360)
      expect(shot.h).toBeLessThanOrEqual(tall * area.h + 1e-6)
      expect(shot.w).toBeLessThanOrEqual(tall * aspect * area.w + 1e-6)
    }
  })
})

describe('bulbs', () => {
  const mask: Mask = { width: 60, height: 40, alpha: Uint8Array.from({ length: 2400 }, (_, i) => (i % 60 < 30 ? 255 : 0)) }

  it('fills a shape with as many bulbs as allowed, all inside it', () => {
    const { points } = stipple(mask, 120)
    expect(points.length).toBeGreaterThan(80)
    expect(points.length).toBeLessThanOrEqual(120)
    expect(points.every(([x]) => x < 30)).toBe(true)
  })

  it('lights nothing for an empty shape', () => expect(stipple({ ...mask, alpha: new Uint8Array(2400) }, 100).points).toHaveLength(0))

  it.each([
    ['tent', (put: Parameters<typeof tentStrings>[0]) => tentStrings(put, 900)],
    ['arch', (put: Parameters<typeof tentStrings>[0]) => arch(put, 300)],
    ['rays', (put: Parameters<typeof tentStrings>[0]) => rays(put, 300)],
    ['halo', (put: Parameters<typeof tentStrings>[0]) => halo(put, 300)],
    ['star', (put: Parameters<typeof tentStrings>[0]) => star(put, 300)],
    ['frame', (put: Parameters<typeof tentStrings>[0]) => frame(put, 300, [0, 4, 0], 3, 5, 1, 0.1)],
    ['board', (put: Parameters<typeof tentStrings>[0]) => board(put, mask, 300, [0, 4, 0], 3)],
  ])('%s gives every bulb a real place above the floor, the same each time', (_, fill) => {
    const a = build(1000, fill)
    expect(a).toHaveLength(4000)
    expect(a.every(Number.isFinite)).toBe(true)
    for (let i = 0; i < 1000; i++) expect(a[i * 4 + 1]).toBeGreaterThanOrEqual(0)
    expect(build(1000, fill)).toEqual(a)
  })

  it('ignores bulbs past the limit', () => {
    expect(build(10, (put) => tentStrings(put, 500))).toHaveLength(40)
  })
})

describe('posters', () => {
  const measure = (t: string, size: number) => t.length * size * 0.6
  it('uses the largest lettering that fits', () => {
    expect(fitLines('Short', 300, 2, [90, 50], measure)).toEqual({ size: 90, lines: ['Short'] })
    expect(fitLines('A rather longer title', 300, 2, [90, 40], measure).size).toBe(40)
  })
  it('never runs to more lines than there is room for', () => {
    expect(fitLines('one two three four five six seven eight', 60, 2, [40], measure).lines).toHaveLength(2)
  })
  it("prints an event's date in Whistler time, with its venue or city", () => {
    const event = { slug: 'x', title: 'X', date: '2027-01-16T05:00:00.000Z', image: null, city: 'Whistler, BC' }
    expect(worldEvent({ ...event, venue: null })).toMatchObject({ weekday: 'FRI', day: '15', month: 'JAN', where: 'Whistler, BC', image: null })
    expect(worldEvent({ ...event, venue: { name: 'The GLC' } as never }).where).toBe('The GLC')
  })
})

describe('phones', () => {
  it('asks less of smaller and older devices', () => {
    const desk = qualityFor({ width: 1440, pixelRatio: 2 })
    const phone = qualityFor({ width: 390, pixelRatio: 3, cores: 6 })
    const old = qualityFor({ width: 390, pixelRatio: 3, cores: 8, memory: 2 })
    expect(desk.bulbs).toBeGreaterThan(phone.bulbs)
    expect(phone.bulbs).toBeGreaterThan(old.bulbs)
    expect(phone.pixelRatio).toBeLessThan(3)
    expect(old.mirror).toBe(false)
  })

  it('eases off only after a run of slow frames, a set number of times', () => {
    const slow = pacer(2, 5)
    const answers = Array.from({ length: 20 }, () => slow(40))
    expect(answers.filter(Boolean)).toHaveLength(2)
    expect(answers[4]).toBe(true)
    const fine = pacer(2, 5)
    expect(Array.from({ length: 20 }, () => fine(16)).some(Boolean)).toBe(false)
    const hidden = pacer(2, 5)
    expect(Array.from({ length: 20 }, () => hidden(5000)).some(Boolean)).toBe(false)
  })

  it('knows when there is no graphics chip', () => {
    expect(isSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)')).toBe(true)
    expect(isSoftware('Apple GPU')).toBe(false)
  })
})
