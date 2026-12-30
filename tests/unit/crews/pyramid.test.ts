import { describe, expect, it } from 'vitest'

import { cleanName, crewCodeFrom, isCrewCode, CREW_CODE_LENGTH } from '@/lib/crews/names'
import { acrobat, crewNames, layoutPyramid, MAX_DRAWN, ROW, SPACING } from '@/lib/crews/pyramid'
import { randomCode } from '@/lib/ticketing/codes'

describe('layoutPyramid', () => {
  it('draws one acrobat per ticket, in order, and never one with nothing under them', () => {
    for (let count = 0; count <= MAX_DRAWN; count++) {
      const { spots, empty, more } = layoutPyramid(count)
      expect(spots.filter((s) => s.index !== null).map((s) => s.index)).toEqual(Array.from({ length: count }, (_, i) => i))
      expect(empty).toBe(spots.length - count)
      expect(more).toBe(0)
      const taken = spots.filter((s) => s.index !== null)
      for (const s of taken.filter((t) => t.y < 0)) {
        const under = taken.filter((t) => t.y === s.y + ROW && Math.abs(t.x - s.x) === SPACING / 2)
        expect(under, `acrobat ${s.index} of ${count}`).toHaveLength(2)
      }
    }
  })

  it('frees the arms of exactly those with nobody on their shoulders', () => {
    const { spots } = layoutPyramid(5)
    expect(spots.map((s) => [s.index, s.free])).toEqual([[0, false], [1, false], [2, false], [3, true], [4, true], [null, true]])
  })

  it('shows room for more until a pyramid is complete, then counts who no longer fits', () => {
    expect(layoutPyramid(1).empty).toBe(2)
    expect(layoutPyramid(6).empty).toBe(0)
    expect(layoutPyramid(7).empty).toBe(3)
    expect(layoutPyramid(MAX_DRAWN + 4)).toMatchObject({ empty: 0, more: 4 })
  })

  it('keeps an acrobat looking the same as the crew grows', () => {
    expect(acrobat(3, true)).toEqual(acrobat(3, true))
    expect(acrobat(3, true)).not.toEqual(acrobat(4, true))
  })
})

describe('crewNames', () => {
  it('lists names and only counts people without one', () => {
    expect(crewNames([])).toBe('')
    expect(crewNames([null, null])).toBe('')
    expect(crewNames(['Maya'])).toBe('Maya')
    expect(crewNames(['Maya', 'Jo'])).toBe('Maya and Jo')
    expect(crewNames(['Maya', null, 'Jo', 'Tom'], 2)).toBe('Maya, Jo and 2 more')
  })
})

describe('names and codes', () => {
  it('makes one short plain line', () => {
    expect(cleanName('  The \n\u0000 Lads\t ', 24)).toBe('The Lads')
    expect(cleanName('🎪🎪🎪', 2)).toBe('🎪🎪')
    expect(cleanName('\u200b\u202e', 24)).toBe('')
    expect(cleanName(undefined, 24)).toBe('')
  })

  it('takes a code from a link, however it was shared', () => {
    const code = randomCode(CREW_CODE_LENGTH)
    expect(isCrewCode(code)).toBe(true)
    for (const text of [code, ` ${code.toLowerCase()} `, `https://cirquewhis.com/crew/${code}`, `https://cirquewhis.com/crew/${code}?fbclid=1`, `/events/x?crew=${code}#tickets`]) {
      expect(crewCodeFrom(text), text).toBe(code)
    }
    for (const bad of ['', 'https://cirquewhis.com/events/x', `${code}A`, null]) expect(crewCodeFrom(bad)).toBeNull()
  })
})
