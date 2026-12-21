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
import { djMeta, venueSuggestions } from '@/lib/admin/newEventOptions'

const good: NewEventInput = {
  title: '  Sawdust Session ',
  date: '2027-01-11T06:00:00.000Z',
  endDate: '2027-01-11T11:00:00.000Z',
  category: 'club-nights',
  venue: " Garfinkel's ",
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

  it("checks new DJs' names and links", () => {
    const e = validateNewEvent({ ...good, lineup: [{ newDj: { name: '' } }, { newDj: { name: 'Bad', link: 'javascript:alert(1)' } }] })
    expect(e['lineup.0']).toBe('A new DJ needs a name.')
    expect(e['lineup.1']).toMatch(/Bad's link/)
  })

  it('checks each ticket tier, or the ticket link', () => {
    const e = validateNewEvent({ ...good, tickets: { mode: 'tiers', tiers: [{ name: '', price: -1, capacity: 0 }] } })
    expect(Object.keys(e)).toEqual(['tiers.0.name', 'tiers.0.price', 'tiers.0.capacity'])
    expect(validateNewEvent({ ...good, tickets: { mode: 'tiers', tiers: [] } }).tickets).toMatch(/at least one/)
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
    expect(eventData(good, [3, 9])).toMatchObject({
      title: 'Sawdust Session',
      venue: "Garfinkel's",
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
  it('suggests the most used venues first, ignoring case and blanks', () => {
    expect(venueSuggestions(['The GLC', "Garfinkel's", 'the glc ', '', null, 'Maxx Fish', 'The GLC'])).toEqual(['The GLC', "Garfinkel's", 'Maxx Fish'])
  })
})
