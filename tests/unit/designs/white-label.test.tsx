import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { createDeck, IDLE } from '@/designs/white-label/deck'
import { CAMUKG, nightFrom } from '@/designs/white-label/night'
import { Record, RewindButton } from '@/designs/white-label/Record'
import { between, CHAPTERS, INNER, OUTER, progressAt, shotAt, shots, TRACK } from '@/designs/white-label/scene/path'
import { stack, words } from '@/designs/white-label/scene/print'
import { isSoftware, pacer, qualityFor } from '@/designs/white-label/scene/quality'
import { cut, CUT, hits, LOOP } from '@/designs/white-label/tune'

const run = (deck: ReturnType<typeof createDeck>, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) deck.tick(1 / 60)
}

describe('the night', () => {
  const event = {
    title: 'WHIS PRESENTS: CAMUKG',
    slug: 'camukg',
    // 10pm in Whistler is already the 19th in UTC.
    date: '2027-01-19T05:00:00.000Z',
    city: 'Whistler',
    venue: null,
    djs: [],
    lineup: [{ name: 'Suski' }, { name: 'Somebody New' }],
  }
  it('uses the built-in details until the event is in the admin', () => {
    expect(nightFrom([])).toEqual(CAMUKG)
    expect(nightFrom([{ ...event, title: 'Another night' }]).href).toBe('/events')
  })
  it('follows the event once it is there, on Whistler time', () => {
    expect(nightFrom([{ ...event, title: 'Another night' }, event])).toMatchObject({
      when: 'Monday 18 January', day: '18', month: 'JAN', city: 'Whistler', lineup: ['Suski', 'Somebody New'], href: '/events/camukg',
    })
  })
  it('keeps the built-in venue and lineup when the event leaves them blank', () => {
    expect(nightFrom([{ ...event, city: null, lineup: null }])).toMatchObject({ venue: 'Après Après', city: 'Whistler, BC', lineup: CAMUKG.lineup })
  })
})

describe('the deck', () => {
  it('gets up to speed by itself and stays inside the pattern', () => {
    const deck = createDeck()
    run(deck, 30)
    expect(deck.speed).toBeCloseTo(IDLE, 2)
    expect(deck.beat).toBeGreaterThanOrEqual(0)
    expect(deck.beat).toBeLessThan(LOOP)
  })
  it('goes where a hand takes it, within reason, and carries on after', () => {
    const deck = createDeck()
    run(deck, 1)
    deck.hold(-50)
    run(deck, 1)
    expect(deck.speed).toBeCloseTo(-6)
    deck.release()
    run(deck, 3)
    expect(deck.speed).toBeCloseTo(IDLE, 2)
  })
  it('rewinds hard, then drops back in at the very start', () => {
    const deck = createDeck()
    run(deck, 3)
    deck.rewind(1)
    run(deck, 0.8)
    expect(deck.rewinding).toBe(true)
    expect(deck.speed).toBeLessThan(-6)
    while (deck.rewinding) deck.tick(1 / 60)
    expect(deck.beat).toBe(0)
    expect(deck.speed).toBe(0)
  })
  it('turns the label upright to be read', () => {
    const deck = createDeck()
    run(deck, 5)
    deck.settle(true)
    run(deck, 5)
    const turns = deck.label / (Math.PI * 2)
    expect(turns).toBeCloseTo(Math.round(turns), 3)
  })
})

describe('the pattern in the groove', () => {
  it.each(['A', 'B'] as const)('side %s has a bump where each kick lands, and wraps round cleanly', (side) => {
    const groove = cut(side)
    expect(groove).toHaveLength(LOOP * CUT * 4)
    expect(Math.min(...groove)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...groove)).toBeLessThanOrEqual(1)
    const kicks = hits(side).filter((h) => h.part === 'kick')
    for (const k of kicks) expect(groove[Math.round(k.beat * CUT) * 4]).toBeCloseTo(k.level)
    expect(hits(side).every((h) => h.beat >= 0 && h.beat < LOOP)).toBe(true)
  })
  it('skips the third beat on side A and never on side B', () => {
    const onThree = (side: 'A' | 'B') => hits(side).filter((h) => h.part === 'kick' && h.beat % 4 === 2).length
    expect(onThree('A')).toBe(0)
    expect(onThree('B')).toBe(LOOP / 4)
  })
})

describe('the camera', () => {
  it.each([['phone', 390 / 844], ['desktop', 16 / 9]])('has a stop per chapter on a %s, with the needle always on the record', (_, aspect) => {
    const all = shots(aspect)
    expect(all).toHaveLength(CHAPTERS.length)
    for (const s of all) {
      expect(s.needle).toBeGreaterThanOrEqual(INNER)
      expect(s.needle).toBeLessThanOrEqual(OUTER)
      expect(s.far).toBeGreaterThan(0)
    }
    // Words only pass one way, in page order.
    const tracks = all.map((s) => s.track)
    expect(tracks).toEqual([...tracks].sort((a, b) => a - b))
  })
  it('goes from one stop to the next without jumping', () => {
    const [a, b] = shots(0.46)
    expect(between(a, b, 0)).toEqual(a)
    expect(between(a, b, 1).far).toBeCloseTo(b.far)
    expect(between(a, b, 1).at).toBeCloseTo(b.at)
    expect(shotAt(shots(0.46), 99).needle).toBe(shots(0.46).at(-1)!.needle)
    expect(shotAt(shots(0.46), -1)).toEqual(a)
  })
  it('rests while a chapter is pinned and moves between them', () => {
    const stops = [{ start: 0, end: 100 }, { start: 300, end: 400 }, { start: 600, end: 700 }]
    expect(progressAt(-20, stops)).toBe(0)
    expect(progressAt(60, stops)).toBe(0)
    expect(progressAt(200, stops)).toBeCloseTo(0.5)
    expect(progressAt(350, stops)).toBe(1)
    expect(progressAt(9999, stops)).toBe(2)
    expect(progressAt(10, [])).toBe(0)
  })
})

describe('the words in the vinyl', () => {
  it('splits names over two even lines where that reads better', () => {
    expect(stack('CAMUKG')).toEqual(['CAM', 'UKG'])
    expect(stack('Après Après')).toEqual(['APRÈS', 'APRÈS'])
    expect(stack('The Old Mill')).toEqual(['THE OLD', 'MILL'])
    expect(stack('Garfinkels')).toEqual(['GARFINKELS'])
    expect(stack('GLC')).toEqual(['GLC'])
  })
  it('presses in the name, date, venue and lineup, first line furthest away', () => {
    const list = words(CAMUKG)
    expect(list.map((w) => w.text)).toEqual(['CAM', 'UKG', '18', 'JAN', 'APRÈS', 'APRÈS', 'RUFFNECK', 'SUSKI', 'CAMUKG'])
    expect(list[0].offset).toBeGreaterThan(list[1].offset)
    expect(list.filter((w) => w.track === TRACK.lineup)).toHaveLength(3)
  })
})

describe('what the device is asked for', () => {
  it('asks less of weak devices', () => {
    expect(qualityFor({ width: 390, pixelRatio: 3, cores: 2 })).toMatchObject({ samples: 0, pixelRatio: 1.25 })
    expect(qualityFor({ width: 390, pixelRatio: 3 }).points).toBeLessThan(qualityFor({ width: 1400, pixelRatio: 2 }).points)
  })
  it('eases off when frames run late, but not for a hidden tab, and only three times', () => {
    const slow = pacer()
    expect(Array.from({ length: 100 }, () => slow(16)).some(Boolean)).toBe(false)
    expect(Array.from({ length: 100 }, () => slow(5000)).some(Boolean)).toBe(false)
    expect(Array.from({ length: 900 }, () => slow(40)).filter(Boolean)).toHaveLength(3)
  })
  it('knows a browser with no graphics chip', () => {
    expect(isSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))')).toBe(true)
    expect(isSoftware('Apple GPU')).toBe(false)
  })
})

describe('without 3D', () => {
  it('shows the words, and no Rewind button that would do nothing', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const { container } = render(
      <Record night={CAMUKG}>
        <h1>CAMUKG</h1>
        <RewindButton />
      </Record>,
    )
    expect(screen.getByRole('heading', { name: 'CAMUKG' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Rewind' })).toBeNull()
    expect(container.querySelector('[data-wl]')).toBeNull()
    fireEvent.pointerDown(container.firstElementChild!)
    vi.restoreAllMocks()
  })
})
