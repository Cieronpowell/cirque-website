import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { createDeck, IDLE } from '@/designs/white-label/deck'
import { chaptersFor, stack, type Kind } from '@/designs/white-label/chapters'
import { CAMUKG, nights } from '@/designs/white-label/night'
import { Record, RewindButton } from '@/designs/white-label/Record'
import { between, INNER, OUTER, progressAt, shotAt, shots } from '@/designs/white-label/scene/path'
import { words } from '@/designs/white-label/scene/print'
import { isSoftware, pacer, qualityFor } from '@/designs/white-label/scene/quality'
import { cut, CUT, hits, LOOP } from '@/designs/white-label/tune'

const run = (deck: ReturnType<typeof createDeck>, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) deck.tick(1 / 60)
}

const event = (title: string, date: string, more = {}) => ({
  title, slug: title.toLowerCase().replace(/\W+/g, '-'), date, category: 'club-nights' as const, city: 'Whistler', venue: null, djs: [], lineup: [], ticketUrl: null, ticketTiers: { docs: [] }, ...more,
})
// 10pm in Whistler on the 18th is already the 19th in UTC.
const camukg = (more = {}) => event('WHIS PRESENTS: CAMUKG', '2027-01-19T06:00:00.000Z', more)
const nye = event('New Year', '2027-01-01T05:00:00.000Z', { ticketUrl: 'https://example.com' })
const later = event('Later', '2027-02-13T05:00:00.000Z')
const before = new Date('2026-12-29T00:00:00Z')
const after = new Date('2027-01-20T00:00:00Z')

describe('the nights', () => {
  it('puts CAMUKG among the next events, in date order, before it is in the admin', () => {
    const list = nights([later, nye], [later, nye], before)
    expect(list.map((n) => [n.night.title, n.star])).toEqual([['New Year', false], ['CAMUKG', true], ['Later', false]])
    expect(list[1].night).toMatchObject({ when: 'Monday 18 January', place: 'Après Après', href: '/events', action: 'All events' })
  })
  it('follows the event once it is there, on Whistler time, and never shows it twice', () => {
    const listed = camukg({ lineup: [{ name: 'Suski' }, { name: 'Somebody New' }], ticketUrl: 'https://example.com' })
    const list = nights([nye, listed], [nye, listed], before)
    expect(list).toHaveLength(2)
    expect(list[1]).toMatchObject({ star: true, night: { title: 'CAMUKG', when: 'Monday 18 January', day: '18', month: 'JAN', lineup: ['Suski', 'Somebody New'], href: '/events/whis-presents-camukg', action: 'Tickets' } })
  })
  it('shows it even when nearer events fill the homepage', () => {
    const list = nights([nye, nye, nye], [nye, nye, nye, camukg()], before)
    expect(list.map((n) => n.star)).toEqual([false, false, true])
  })
  it('keeps the built-in venue and lineup while the event leaves them blank, and offers no tickets it lacks', () => {
    expect(nights([], [camukg()], before)[0].night).toMatchObject({ place: 'Après Après', lineup: CAMUKG.lineup, action: 'Details' })
  })
  it('keeps the built-in night up while it is on, not just until doors', () => {
    expect(nights([], [], new Date('2027-01-19T06:00:00Z'))).toHaveLength(1) // 10pm on the 18th
    expect(nights([], [], new Date('2027-01-19T12:00:00Z'))).toHaveLength(0) // 4am on the 19th
  })
  it('drops the night once it is over', () => {
    expect(nights([later], [later], after).map((n) => n.night.title)).toEqual(['Later'])
    expect(nights([], [], after)).toEqual([])
  })
})

describe('the page', () => {
  const page = chaptersFor(nights([nye], [nye], before), ['4Shore', 'Eeda'])
  it('has every part of the homepage, with the hush right before CAMUKG', () => {
    expect(page.map((c) => c.kind)).toEqual(['label', 'groove', 'event', 'hush', 'drop', 'names', 'residents', 'photos', 'close'])
  })
  it('leaves out what there is nothing to say about', () => {
    expect(chaptersFor([], []).map((c) => c.kind)).toEqual(['label', 'groove', 'photos', 'close'])
  })
  it('presses in dates, the name, the lineup and the residents, first line furthest away', () => {
    const list = words(page)
    expect(list.map((w) => w.text)).toEqual(['31', 'DEC', 'CAM', 'UKG', 'RUFFNECK', 'SUSKI', 'CAMUKG', '4SHORE', 'EEDA'])
    expect(list[0].offset).toBeGreaterThan(list[1].offset)
    expect(new Set(list.map((w) => w.track)).size).toBe(4)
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
  it('all but stops for the hush, then picks up', () => {
    const deck = createDeck()
    deck.pace(0.05)
    run(deck, 4)
    expect(deck.speed).toBeCloseTo(0.05, 2)
    deck.pace(1)
    run(deck, 4)
    expect(deck.speed).toBeCloseTo(1, 2)
  })
  it('stops the lights following the drums when it is spun fast, so nothing flashes', () => {
    const deck = createDeck()
    run(deck, 4)
    expect(deck.pulse).toBeCloseTo(IDLE, 1)
    // Rubbing back and forth, five times a second.
    expect(deck.steady).toBe(1)
    let most = 0
    let follow = 0
    for (let i = 0; i < 20; i++) {
      deck.hold(i % 2 ? 6 : -6)
      run(deck, 0.1)
      if (i > 1) {
        most = Math.max(most, deck.pulse)
        follow = Math.max(follow, deck.steady)
      }
    }
    expect(most).toBeLessThan(0.1)
    expect(follow).toBeLessThan(0.1)
    // Held still, the groove gets its light back.
    deck.hold(0)
    run(deck, 3)
    expect(deck.steady).toBe(1)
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
  const KINDS = ['label', 'groove', 'event', 'event', 'hush', 'drop', 'names', 'residents', 'photos', 'close'] as const satisfies Kind[]
  it.each([['phone', 390 / 844], ['desktop', 16 / 9]])('has a stop per chapter on a %s, with the needle always on the record', (_, aspect) => {
    const all = shots(KINDS, aspect)
    expect(all).toHaveLength(KINDS.length)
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
    const [a, b] = shots(KINDS, 0.46)
    expect(between(a, b, 0)).toEqual(a)
    expect(between(a, b, 1).far).toBeCloseTo(b.far)
    expect(between(a, b, 1).at).toBeCloseTo(b.at)
    expect(shotAt(shots(KINDS, 0.46), 99).needle).toBe(shots(KINDS, 0.46).at(-1)!.needle)
    expect(shotAt(shots(KINDS, 0.46), -1)).toEqual(a)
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
      <Record pressing={{ chapters: chaptersFor([], []), photos: [] }}>
        <h1>CAMUKG</h1>
        <RewindButton />
      </Record>,
    )
    expect(screen.getByRole('heading', { name: 'CAMUKG' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Rewind' })).toBeNull()
    expect(container.querySelector('[data-wl]')).toBeNull()
    vi.restoreAllMocks()
  })
})
