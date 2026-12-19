import { describe, expect, it } from 'vitest'

import { pickDoorEvent } from '@/lib/ticketing/door'

const fri = { id: 1, date: '2027-01-16T05:00:00Z' } // Fri 10pm Whistler
const sat = { id: 2, date: '2027-01-17T05:00:00Z' } // Sat 10pm
const next = { id: 3, date: '2027-01-24T05:00:00Z' }

describe('pickDoorEvent', () => {
  it('picks tonight, not last night', () => {
    expect(pickDoorEvent([fri, sat, next], new Date('2027-01-17T06:30:00Z'))?.id).toBe(2)
    expect(pickDoorEvent([fri, sat, next], new Date('2027-01-16T07:00:00Z'))?.id).toBe(1)
  })
  it('picks a night up to three hours before doors, then the next one', () => {
    expect(pickDoorEvent([sat, next], new Date('2027-01-17T03:00:00Z'))?.id).toBe(2)
    expect(pickDoorEvent([next], new Date('2027-01-17T03:00:00Z'))?.id).toBe(3)
    expect(pickDoorEvent([], new Date())).toBeNull()
  })
})
