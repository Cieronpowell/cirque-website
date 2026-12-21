import { describe, expect, it } from 'vitest'

import {
  errorsForStep,
  eventData,
  firstStepWithError,
  linkField,
  ticketSummary,
  validateNewEvent,
  type NewEventInput,
} from '@/lib/admin/newEvent'
import { djMeta, venueOptions } from '@/lib/admin/newEventOptions'

const good: NewEventInput = {
  title: '  Sawdust Session ',
  date: '2027-01-11T06:00:00.000Z',
  endDate: '2027-01-11T11:00:00.000Z',
  category: 'club-nights',
  venue: { id: 8 },
  summary: '',
  image: null,
  lineup: [{ id: 3 }, { newDj: { name: 'Okapi', link: 'https://soundcloud.com/okapi' } }],
  tickets: { mode: 'tiers', tiers: [{ name: 'Early bird', price: 20, capacity: 50 }] },
  publish: true,
}

describe('validateNewEvent', () => {
  it('accepts a complete event', () => {
    expect(validateNewEvent(good)).toEqual({})
  })

  it('asks for a name, a start time and a kind of night in plain words', () => {
    const e = validateNewEvent({ ...good, title: ' ', date: 'nope', category: 'rave' as never })
    expect(e).toMatchObject({ title: 'Give the event a name.', date: 'Pick when doors open.', category: 'Pick what kind of night it is.' })
  })

  it('refuses a finish before the start', () => {
    expect(validateNewEvent({ ...good, endDate: '2027-01-10T06:00:00.000Z' }).endDate).toBe('It has to finish after it starts.')
  })

  it('checks a new venue', () => {
    expect(validateNewEvent({ ...good, venue: { newVenue: { name: ' ' } } }).venue).toBe('Give the new venue a name.')
    expect(validateNewEvent({ ...good, venue: { newVenue: { name: 'Club', capacity: 2.5 } } }).venue).toMatch(/whole number/)
    expect(validateNewEvent({ ...good, venue: null })).toEqual({})
  })

  it("checks new DJs' names and links", () => {
    const e = validateNewEvent({ ...good, lineup: [{ newDj: { name: '' } }, { newDj: { name: 'Bad', link: 'javascript:alert(1)' } }] })
    expect(e['lineup.0']).toBe('A new DJ needs a name.')
    expect(e['lineup.1']).toMatch(/Bad's link/)
  })

  it('checks each ticket tier, or the ticket link', () => {
    const e = validateNewEvent({ ...good, tickets: { mode: 'tiers', tiers: [{ name: '', price: -1, capacity: 0 }] } })
    expect(Object.keys(e)).toEqual(['tiers.0.name', 'tiers.0.price', 'tiers.0.capacity'])
    expect(validateNewEvent({ ...good, tickets: { mode: 'tiers', tiers: [] } }).tickets).toMatch(/at least one/)
    const limited = (maxPerBuyer: number | null) =>
      validateNewEvent({ ...good, tickets: { mode: 'tiers', tiers: [{ name: 'Early bird', price: 20, capacity: 50, maxPerBuyer }] } })
    expect(limited(1)).toEqual({})
    expect(limited(null)).toEqual({})
    expect(Object.keys(limited(0))).toEqual(['tiers.0.maxPerBuyer'])
    expect(Object.keys(limited(NaN))).toEqual(['tiers.0.maxPerBuyer'])
    expect(validateNewEvent({ ...good, tickets: { mode: 'link', url: 'tickets.com' } }).tickets).toMatch(/https/)
    expect(validateNewEvent({ ...good, tickets: { mode: 'none' } })).toEqual({})
  })
})

describe('steps', () => {
  it('sends people back to the first step with a problem', () => {
    expect(firstStepWithError({})).toBeNull()
    expect(firstStepWithError({ 'tiers.0.price': 'x', 'lineup.1': 'y' })).toBe(1)
    expect(firstStepWithError({ tickets: 'x', title: 'y' })).toBe(0)
  })
  it('shows each problem on its own step', () => {
    const e = { title: 'a', 'lineup.0': 'b', 'tiers.0.name': 'c', tickets: 'd' }
    expect(errorsForStep(e, 0)).toEqual({ title: 'a' })
    expect(errorsForStep(e, 1)).toEqual({ 'lineup.0': 'b' })
    expect(errorsForStep(e, 2)).toEqual({ 'tiers.0.name': 'c', tickets: 'd' })
  })
})

describe('linkField', () => {
  it("files a new DJ's link under the right site", () => {
    expect(linkField('https://www.instagram.com/okapi')).toEqual({ instagram: 'https://www.instagram.com/okapi' })
    expect(linkField('https://soundcloud.com/okapi')).toEqual({ soundcloud: 'https://soundcloud.com/okapi' })
    expect(linkField('https://ra.co/dj/okapi')).toEqual({ residentAdvisor: 'https://ra.co/dj/okapi' })
    expect(linkField('https://okapi.ca')).toEqual({ website: 'https://okapi.ca' })
    expect(linkField('')).toEqual({})
    expect(linkField('not a url')).toEqual({})
  })
})

describe('eventData', () => {
  it('trims text, keeps the running order and publishes when asked', () => {
    expect(eventData(good, [3, 9], 8)).toMatchObject({
      title: 'Sawdust Session',
      venue: 8,
      summary: null,
      djs: [3, 9],
      ticketUrl: null,
      _status: 'published',
    })
  })
  it('stores a ticket link and saves drafts as drafts', () => {
    const d = eventData({ ...good, publish: false, tickets: { mode: 'link', url: ' https://x.test/t ' } }, [])
    expect(d).toMatchObject({ ticketUrl: 'https://x.test/t', _status: 'draft' })
  })
})

describe('ticketSummary', () => {
  it('reads like a sentence', () => {
    expect(ticketSummary({ mode: 'tiers', tiers: [{ name: 'Early bird', price: 20, capacity: 50, maxPerBuyer: 1 }] })).toBe('Early bird $20 (50, max 1 each)')
    expect(ticketSummary({ mode: 'tiers', tiers: [{ name: 'Early bird', price: 20, capacity: 50 }, { name: 'Tier 1', price: 27.5, capacity: 150 }] })).toBe(
      'Early bird $20 (50), Tier 1 $27.50 (150)',
    )
    expect(ticketSummary({ mode: 'none' })).toBe('Not on sale yet')
  })
})

describe('picker options', () => {
  it('describes a DJ in one short line', () => {
    expect(djMeta({ resident: true, genres: ['House', 'Disco', 'Breaks'], basedIn: 'Whistler, BC' })).toBe('Resident · House, Disco · Whistler, BC')
    expect(djMeta({})).toBe('')
  })
  it('lists the most used venues first, then by name', () => {
    const venues = [
      { id: 1, name: 'Maxx Fish', city: 'Whistler, BC', capacity: 250 },
      { id: 2, name: 'The GLC', city: 'Whistler, BC', capacity: 300 },
      { id: 3, name: "Garfinkel's" },
    ]
    expect(venueOptions(venues, [2, 2, 1, null]).map((v) => v.name)).toEqual(['The GLC', 'Maxx Fish', "Garfinkel's"])
    expect(venueOptions(venues, []).find((v) => v.id === 1)?.meta).toBe('Whistler, BC · holds 250')
  })
})
