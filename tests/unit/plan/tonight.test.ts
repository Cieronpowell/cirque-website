import { describe, expect, it } from 'vitest'

import { defaultRides } from '@/lib/defaults'
import type { RunItem } from '@/lib/plan/runSheet'
import { guestNight, guestSets, isShowing, pickTonight, telHref } from '@/lib/plan/tonight'
import { validatePhone, validateUrl } from '@/lib/validators'

const items: RunItem[] = [
  { id: 'b', kind: 'set', title: 'Suski', start: 120, length: 120, who: 'Sam', note: 'Fee in cash', done: true },
  { id: 'a', kind: 'set', title: 'Ruffneck', start: 0, length: 120 },
  { id: 'c', kind: 'set', title: 'Secret guest', start: 240, length: 60, teamOnly: true },
  { id: 'd', kind: 'job', title: 'Pay the DJs', start: 250, length: 0 },
]
const sets = guestSets(items)
const night = { end: 300, sets, clock: 22 * 60 }

describe('what guests see on the night', () => {
  it('is only names and times, in order, with nothing for the team', () => {
    expect(sets).toEqual([
      { title: 'Ruffneck', start: 0, length: 120 },
      { title: 'Suski', start: 120, length: 120 },
    ])
  })

  it('shows from three hours before doors until three hours after closing', () => {
    expect([-181, -180, 480, 481].map((at) => isShowing(night, at))).toEqual([false, true, true, false])
    // With no end time, a four-hour night, or longer if the sets are.
    expect([420, 421].map((at) => isShowing({ end: null, sets: [] }, at))).toEqual([true, false])
    expect(isShowing({ end: null, sets: [{ title: 'Long', start: 0, length: 400 }] }, 580)).toBe(true)
  })

  it('names who is on and who is next', () => {
    expect(guestNight(night, -30)).toMatchObject({ heading: 'Tonight', doors: '10 PM', now: null, next: { title: 'Ruffneck' }, showTimes: true })
    expect(guestNight(night, 60)).toMatchObject({ doors: null, now: { title: 'Ruffneck' }, next: { title: 'Suski' }, percent: 50 })
    expect(guestNight(night, 120)).toMatchObject({ now: { title: 'Suski' }, next: null })
  })

  it('only says the night is over once it is, not while a set it keeps quiet about is on', () => {
    expect(guestNight(night, 250)).toMatchObject({ now: null, next: null, finished: false, showTimes: false })
    expect(guestNight(night, 300).finished).toBe(true)
    expect(guestNight({ ...night, end: null }, 400).finished).toBe(false)
    // Running late: still playing past the end time.
    expect(guestNight({ ...night, end: 200 }, 210)).toMatchObject({ now: { title: 'Suski' }, finished: false })
  })

  it('says Today for a daytime event', () => {
    expect([4, 5, 13, 15, 16, 22].map((h) => guestNight({ ...night, clock: h * 60 }, 0).heading)).toEqual(['Tonight', 'Today', 'Today', 'Today', 'Tonight', 'Tonight'])
  })
})

describe('which event /tonight opens', () => {
  const now = new Date('2027-01-19T07:00:00Z')
  const event = (id: string, from: number, to?: number) => ({
    id,
    date: new Date(now.getTime() + from * 36e5).toISOString(),
    endDate: to === undefined ? null : new Date(now.getTime() + to * 36e5).toISOString(),
  })
  const festival = event('festival', -30, 20)
  const club = event('club', -1, 3)
  const later = event('later', 2, 6)
  const latest = event('latest', 2.5)
  const over = event('over', -8, -2)
  const longOver = event('longOver', -9, -4)

  it.each([
    ['club', [later, festival, club, over]],
    ['festival', [festival, later, over]],
    ['later', [latest, over, later]],
    ['over', [longOver, over]],
  ])('%s', (id, events) => {
    expect(pickTonight(events, now)?.id).toBe(id)
    expect(pickTonight([...events].reverse(), now)?.id).toBe(id)
  })

  it('counts a night with no end time as on for four hours, and copes with none', () => {
    expect(pickTonight([event('open', -3.9), later], now)?.id).toBe('open')
    expect(pickTonight([event('open', -4.1), later], now)?.id).toBe('later')
    expect(pickTonight([], now)).toBeNull()
  })
})

describe('ways home', () => {
  it('dials the number as typed', () => {
    expect(telHref('604-932-3333')).toBe('tel:6049323333')
    expect(telHref('+1 (604) 932 3333')).toBe('tel:+16049323333')
  })

  it('takes phone numbers and nothing else', () => {
    for (const ok of ['', null, '604-932-3333', '+1 (604) 932.3333']) expect(validatePhone(ok)).toBe(true)
    for (const bad of ['911', 'call us', '604-932-3333 ext 2', 6049323333]) expect(validatePhone(bad)).toMatch(/full phone number/)
  })

  it('starts with entries the admin would accept, each with a way to reach it', () => {
    for (const r of defaultRides) {
      expect([validatePhone(r.phone), validateUrl(r.link)]).toEqual([true, true])
      expect(r.phone || r.link).toBeTruthy()
      expect((r.details ?? '').length).toBeLessThanOrEqual(160)
    }
  })
})
