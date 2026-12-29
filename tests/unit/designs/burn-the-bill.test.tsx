import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { dripMap, lineHeights, wrap } from '@/designs/burn-the-bill/drawPoster'
import { BurnStage } from '@/designs/burn-the-bill/BurnStage'
import { rowShares, Stretched, StretchList } from '@/designs/burn-the-bill/StretchList'
import { fieldAt, Hand, makeNoise, MAX_FIRES } from '@/designs/burn-the-bill/lib/fire'
import { buildPosters, posterLines, posterTitle } from '@/designs/burn-the-bill/lib/posters'
import { PER_SHEET, sheetTop, wallHeight, wallPosition } from '@/designs/burn-the-bill/lib/wall'
import type { Event } from '@/payload-types'

const night = (title: string, more: Partial<Event> = {}) =>
  ({ id: 1, title, slug: 'a-night', date: '2027-01-16T06:00:00.000Z', category: 'club-nights', city: 'Whistler, BC', ...more }) as Event

describe('poster wording', () => {
  it('drops a date from the end of a title, because the poster prints it', () => {
    expect(posterTitle('The Cirque at Maxx Fish · January 29')).toBe('The Cirque at Maxx Fish')
    expect(posterTitle('Ullr All Night')).toBe('Ullr All Night')
  })

  it('keeps small words with the word they belong to', () => {
    expect(posterLines("New Year's Eve at the GLC")).toEqual(['NEW', "YEAR'S", 'EVE', 'AT THE GLC'])
    expect(posterLines('The Cirque')).toEqual(['THE CIRQUE'])
    expect(posterLines('Sleep When You Give in to')).toEqual(['SLEEP', 'WHEN', 'YOU', 'GIVE IN TO'])
  })

  it('never prints more lines than fit, and never loses a word', () => {
    const title = 'One Very Long Name For A Night That Goes On Until Sunrise'
    const lines = posterLines(title)
    expect(lines.length).toBeLessThanOrEqual(4)
    expect(lines.join(' ')).toBe(title.toUpperCase())
  })

  it('opens with the name, gives every night a sheet and closes with the mailing list', () => {
    const posters = buildPosters([night('Ullr All Night', { lineup: [{ name: 'Suski' }], ticketUrl: 'https://example.com' }), night('Quiet One')])
    expect(posters.map((p) => p.act)).toEqual(['curtain', 'ball', 'melt', 'bulbs'])
    // 06:00 UTC on the 16th is still the 15th in Whistler.
    expect(posters[1]).toMatchObject({ href: '/events/a-night', cta: 'Tickets', small: ['Suski'], lines: ['ULLR', 'ALL', 'NIGHT', 'FRI 15 JAN'] })
    expect(posters[2].cta).toBe('Details')
    expect(posters[3].href).toBe('#mailing-list')
  })

  it('still has two sheets when there are no events', () => {
    expect(buildPosters([])).toHaveLength(2)
  })
})

describe('scrolling the wall', () => {
  it('holds a sheet still, then burns it, then shows the next', () => {
    expect(wallPosition(0, 800, 3)).toEqual({ index: 0, burn: 0 })
    expect(wallPosition(100, 800, 3)).toEqual({ index: 0, burn: 0 })
    const mid = wallPosition(700, 800, 3)
    expect(mid.index).toBe(0)
    expect(mid.burn).toBeGreaterThan(0.5)
    expect(wallPosition(sheetTop(1, 800), 800, 3)).toEqual({ index: 1, burn: 0 })
  })

  it('never burns the last sheet, however far down the page goes', () => {
    expect(wallPosition(99999, 800, 3)).toEqual({ index: 2, burn: 0 })
    expect(wallPosition(-50, 800, 3)).toEqual({ index: 0, burn: 0 })
  })

  it('is exactly tall enough for the last sheet to fill the screen', () => {
    expect(wallHeight(5)).toBe(4 * PER_SHEET + 1)
  })
})

describe('fire', () => {
  const noise = makeNoise()

  it('leaves paper alone until something is lit, and burns all of it by the end of the scroll', () => {
    for (const [x, y] of [[0, 0], [0.5, 1], [1, 2], [0.3, 1.7]]) {
      expect(fieldAt(x, y, 2, 0, [], noise)).toBeGreaterThan(1)
      expect(fieldAt(x, y, 2, 1, [], noise)).toBeLessThan(0)
    }
  })

  it('burns from the bottom up when scrolling', () => {
    expect(fieldAt(0.5, 1.95, 2, 0.5, [], noise)).toBeLessThan(0)
    expect(fieldAt(0.5, 0.05, 2, 0.5, [], noise)).toBeGreaterThan(0)
  })

  it('burns a hole around a finger', () => {
    const fires = [{ x: 0.5, y: 1, r: 0.4 }]
    expect(fieldAt(0.5, 1, 2, 0, fires, noise)).toBeLessThan(0)
    expect(fieldAt(0.5, 0.1, 2, 0, fires, noise)).toBeGreaterThan(0)
  })

  it('heals if the finger lifts early', () => {
    const hand = new Hand()
    hand.press(0.5, 0.5)
    for (let i = 0; i < 10; i++) hand.step(0.05, 2)
    expect(hand.biggest()).toBeGreaterThan(0.05)
    hand.release()
    for (let i = 0; i < 20; i++) expect(hand.step(0.05, 2)).toBe(false)
    expect(hand.fires).toEqual([])
  })

  it('takes the whole sheet once held long enough, even after letting go', () => {
    const hand = new Hand()
    hand.press(0.5, 0.5)
    for (let i = 0; i < 20; i++) hand.step(0.05, 2)
    hand.release()
    let gone = false
    for (let i = 0; i < 100 && !gone; i++) gone = hand.step(0.05, 2)
    expect(gone).toBe(true)
  })

  it('leaves a trail when dragged, without outgrowing what the shader can draw', () => {
    const hand = new Hand()
    hand.press(0, 0)
    for (let i = 1; i < 40; i++) hand.move(i * 0.1, 0)
    expect(hand.fires).toHaveLength(MAX_FIRES)
  })
})

describe('printing', () => {
  it('shares the height out in full, with short words taller', () => {
    const [short, long] = lineHeights([1, 6], 500)
    expect(short + long).toBeCloseTo(500)
    expect(short).toBeGreaterThan(long)
  })

  it('wraps a line-up between names, never inside one', () => {
    expect(wrap(['AA', 'BB', 'CC DD'], (t) => t.length, 8)).toEqual(['AA · BB', 'CC DD'])
    expect(wrap([], () => 0, 8)).toEqual([])
  })

  it('measures how far below ink each spot is, for the drips', () => {
    // One column, six tall: title ink on the second row, date ink on the fourth.
    const px = new Uint8ClampedArray(6 * 4)
    px[1 * 4] = 255
    px[3 * 4 + 1] = 255
    const map = dripMap(px, 1, 6)
    const row = (y: number) => [map[y * 4], map[y * 4 + 1]]
    expect(row(0)).toEqual([255, 0])
    expect(row(1)).toEqual([0, 0])
    expect(row(2)[0]).toBeGreaterThan(0)
    expect(row(3)).toEqual([0, 255])
    expect(row(4)[1]).toBe(255)
  })
})

describe('stretched names', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('swells the row in focus and keeps the rest even', () => {
    expect(rowShares(3, null)).toEqual([1, 1, 1])
    const [a, b, c] = rowShares(3, 1)
    expect(b).toBeGreaterThan(a)
    expect(a).toBeCloseTo(c)
  })

  it('leaves headroom for accents', () => {
    const { container, rerender } = render(<Stretched text="Après" />)
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toContain('-24')
    rerender(<Stretched text="Maxx Fish" />)
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 1000 100')
  })

  it('links every row', () => {
    // jsdom has no matchMedia.
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    render(<StretchList rows={[{ key: '1', href: '/events/x', text: 'Ullr', left: 'FRI 15 JAN', right: 'Maxx Fish' }]} />)
    expect(screen.getByRole('link', { name: /FRI 15 JAN\s*Maxx Fish\s*Ullr/ }).getAttribute('href')).toBe('/events/x')
  })
})

describe('without WebGL', () => {
  afterEach(() => vi.restoreAllMocks())

  it('shows the name and the link instead of a blank screen', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<BurnStage posters={buildPosters([night('Ullr')])} fonts={{ giant: '--a', ornate: '--b', small: '--c' }} />)
    await vi.waitFor(() => expect(screen.getByTestId('burn-stage').getAttribute('data-state')).toBe('static'))
    expect(screen.getByRole('link', { name: /all events/i }).getAttribute('href')).toBe('/events')
    expect(screen.queryByRole('button', { name: /burn/i })).toBeNull()
  })
})
