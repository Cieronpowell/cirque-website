import { describe, expect, it } from 'vitest'

import { dateInSand, nightOfDJ, nightOfEvent } from '@/lib/ring/night'
import { keyNote, RECIPES, SCALE, scoreFor, stepLength, styleOf, type Style } from '@/lib/ring/score'

describe('scores', () => {
  it.each([
    ['UKG', 'garage'],
    ['Speed Garage', 'bassline'],
    ['Bassline', 'bassline'],
    ['Drum & Bass', 'dnb'],
    ['Jungle', 'dnb'],
    ['Hard Groove', 'techno'],
    ['Hard House', 'hard'],
    ['Hardstyle', 'hard'],
    ['Tech House', 'house'],
    ['Trance', 'trance'],
    ['Polka', null],
  ])('hears %s as %s', (genre, style) => expect(styleOf(genre)).toBe(style))

  it('plays what most of the bill plays', () => {
    expect(scoreFor('a', ['Trance', 'UKG', 'Garage']).style).toBe('garage')
    expect(scoreFor('a', ['Trance', 'UKG']).style).toBe('trance')
  })

  it('still plays something when no genre is known', () => {
    expect(Object.keys(RECIPES)).toContain(scoreFor('mystery', ['Polka']).style)
  })

  it('keeps every style in tempo and in key, with a hook and a bassline', () => {
    for (const style of Object.keys(RECIPES) as Style[]) {
      for (let i = 0; i < 40; i++) {
        const s = scoreFor(`n${i}`, [], style)
        expect(s.bpm).toBeGreaterThanOrEqual(RECIPES[style].bpm[0])
        expect(s.bpm).toBeLessThanOrEqual(RECIPES[style].bpm[1])
        expect(s.lead.filter((n) => n !== null).length).toBeGreaterThanOrEqual(3)
        expect(s.bass.some((n) => n !== null)).toBe(true)
        for (const n of [...s.bass, ...s.lead]) if (n !== null) expect(SCALE).toContain(n % 12)
      }
    }
  })

  // Flashing faster than three times a second can cause seizures, and the lights follow the kick.
  it('never kicks more than three times a second', () => {
    for (const { bpm, kick } of Object.values(RECIPES)) expect(((bpm[1] / 60) * kick.length) / 4).toBeLessThanOrEqual(3)
  })

  it('swings without changing the length of a bar', () => {
    const s = scoreFor('a', ['UKG'])
    expect(s.swing).toBeGreaterThan(0)
    const bar = Array.from({ length: 16 }, (_, i) => stepLength(s, i)).reduce((a, b) => a + b)
    expect(bar).toBeCloseTo((60 / s.bpm) * 4, 8)
  })

  it('keeps typing in key', () => {
    for (const c of 'abcxyz019@.-_') expect(SCALE).toContain(keyNote(c) % 12)
  })
})

describe('nights', () => {
  const dj = (name: string, genres: string[]) => ({ id: 1, name, slug: name, genres }) as never

  it('take their sound from the DJs on the bill', () => {
    const night = nightOfEvent({ slug: 'nye', title: 'NYE', djs: [dj('a', ['Drum & Bass']), dj('b', ['Jungle'])] })
    expect(night.score.style).toBe('dnb')
    expect(night.href).toBe('/events/nye')
  })

  it("play a DJ's first genre", () => {
    expect(nightOfDJ({ slug: 'a', name: 'A', genres: ['UKG', 'Techno', 'Techno'] }).score.style).toBe('garage')
  })

  it('spell the date in Whistler time', () => {
    expect(dateInSand('2027-01-01T06:00:00Z')).toBe('31|DEC')
    expect(dateInSand('2027-02-06T05:00:00Z')).toBe('5|FEB')
  })
})
