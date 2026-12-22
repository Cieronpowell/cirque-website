import { describe, expect, it } from 'vitest'

import { guestTotals, MAX_GUESTS_PER_ADD, parseGuestLines, validateArrived, validatePlusOnes } from '@/lib/ticketing/guestList'

describe('parseGuestLines', () => {
  it('reads names, plus ones and notes, one per line', () => {
    expect(parseGuestLines('Sam Lee\r\n\n  Alex   Roy +2 \nJo Park+1, with DJ Nova, front row').guests).toEqual([
      { name: 'Sam Lee', plusOnes: 0 },
      { name: 'Alex Roy', plusOnes: 2 },
      { name: 'Jo Park', plusOnes: 1, note: 'with DJ Nova, front row' },
    ])
  })
  it('skips names already on the list or repeated, whatever the capitals or spacing', () => {
    const res = parseGuestLines('sam  lee +1\nNew Person\nNEW PERSON', ['Sam Lee'])
    expect(res.guests.map((g) => g.name)).toEqual(['New Person'])
    expect(res.skipped).toEqual(['sam lee', 'NEW PERSON'])
  })
  it('explains lines it cannot use', () => {
    expect(parseGuestLines('+2').errors).toEqual(['"+2" has no name.'])
    expect(parseGuestLines('Sam +50').errors[0]).toMatch(/most a guest can bring is 20/)
    expect(parseGuestLines('x'.repeat(101)).errors[0]).toMatch(/too long/)
    expect(parseGuestLines(`Sam, ${'x'.repeat(201)}`).errors[0]).toMatch(/note is too long/)
    const many = Array.from({ length: MAX_GUESTS_PER_ADD + 1 }, (_, i) => `Guest ${i}`).join('\n')
    expect(parseGuestLines(many).errors).toEqual(['Add up to 100 guests at a time.'])
  })
})

describe('guest counts', () => {
  it('counts people, not entries', () => {
    expect(guestTotals([{ plusOnes: 2, arrived: 1 }, { plusOnes: null, arrived: null }])).toEqual({ entries: 2, people: 4, arrived: 1 })
  })
  it('only accepts whole numbers that fit the entry', () => {
    expect(validatePlusOnes(null)).toBe(true)
    expect(validatePlusOnes(20)).toBe(true)
    for (const bad of [-1, 1.5, 21, 'x']) expect(validatePlusOnes(bad)).not.toBe(true)
    expect(validateArrived(3, { siblingData: { plusOnes: 2 } })).toBe(true)
    expect(validateArrived(4, { siblingData: { plusOnes: 2 } })).toBe('Only 3 on this entry.')
    expect(validateArrived(-1)).not.toBe(true)
  })
})
