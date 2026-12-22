import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { VenueOverviewBody } from '@/components/admin/VenueOverviewBody'
import { orderNights, venueStats, type VenueNight } from '@/lib/admin/venueOverview'
import type { Venue } from '@/payload-types'

const night = (id: number, over: Partial<VenueNight> = {}): VenueNight => ({
  id,
  title: `Night ${id}`,
  date: '2027-02-01T06:00:00Z',
  headliner: null,
  sold: 0,
  capacity: 0,
  stage: 'listed',
  profit: null,
  ...over,
})

const nights = [
  night(1, { date: '2026-10-25T05:00:00Z', stage: 'ended', sold: 300, capacity: 300, profit: 450_000 }),
  night(2, { date: '2027-01-17T06:00:00Z', stage: 'draft' }),
  night(3, { date: '2026-12-06T06:00:00Z', stage: 'ended', sold: 284, capacity: 300, profit: 250_000 }),
  night(4, { date: '2026-12-31T06:00:00Z', stage: 'on-sale', sold: 212, capacity: 300, headliner: 'Mira Vance' }),
  // Ended with nothing sold and no money logged: left out of both averages.
  night(5, { date: '2026-09-01T06:00:00Z', stage: 'ended' }),
]

describe('orderNights', () => {
  it('lists coming-up nights soonest first, then ended ones latest first', () => {
    expect(orderNights(nights).map((n) => n.id)).toEqual([4, 2, 3, 1, 5])
  })
})

describe('venueStats', () => {
  it('counts nights and averages only ended nights that have something to average', () => {
    const s = venueStats(nights)
    expect(s).toMatchObject({ nights: 5, played: 3, averageCrowd: 292, averageProfit: 350_000 })
    expect(s.next?.id).toBe(4)
  })
  it('has nothing to average for a new venue', () => {
    expect(venueStats([])).toEqual({ nights: 0, played: 0, next: null, averageCrowd: null, averageProfit: null })
  })
})

const venue: Venue = {
  id: 4,
  name: 'The GLC',
  slug: 'the-glc',
  address: '4290 Mountain Square',
  city: 'Whistler, BC',
  capacity: 300,
  teamNotes: { contact: 'Sam, 604-555-0100', loadIn: 'Back door, from 6pm', curfew: '2am' },
  updatedAt: '',
  createdAt: '',
}

describe('VenueOverviewBody', () => {
  it('shows where it is, the numbers, every night and the team notes', () => {
    render(<VenueOverviewBody data={{ venue, nights: orderNights(nights), stats: venueStats(nights) }} />)
    expect(screen.getByText('4290 Mountain Square, Whistler, BC · Holds 300')).toBeTruthy()
    expect(screen.getByRole('link', { name: '+ Add an event here' }).getAttribute('href')).toBe('/admin/new-event?venue=4')
    expect(screen.getByRole('link', { name: 'View on website' }).getAttribute('href')).toBe('/venues/the-glc')
    expect(screen.getByRole('group', { name: 'Table of events' }).tabIndex).toBe(0)
    expect(screen.getByText('292')).toBeTruthy()
    expect(screen.getByText('$3,500.00')).toBeTruthy()

    const rows = screen.getAllByTestId('venue-night')
    expect(rows).toHaveLength(5)
    expect(within(rows[0]).getByRole('link', { name: 'Night 4' }).getAttribute('href')).toBe('/admin/collections/events/4/overview')
    expect(within(rows[0]).getByText('Mira Vance')).toBeTruthy()
    expect(within(rows[0]).getByText('212 / 300')).toBeTruthy()
    expect(within(rows[0]).getByText('On sale')).toBeTruthy()
    expect(within(rows[1]).getByText('Not set')).toBeTruthy()
    expect(within(rows[1]).getByText('Draft')).toBeTruthy()

    expect(screen.getByText('Sam, 604-555-0100')).toBeTruthy()
    expect(screen.getByText('2am')).toBeTruthy()
  })

  it('says what to do when there are no nights or notes yet', () => {
    render(<VenueOverviewBody data={{ venue: { ...venue, teamNotes: {} }, nights: [], stats: venueStats([]) }} />)
    expect(screen.getByText('Nothing here yet.')).toBeTruthy()
    expect(screen.getByText('None booked')).toBeTruthy()
    expect(screen.getAllByText('Not yet')).toHaveLength(2)
    expect(screen.getByRole('link', { name: /Add the contact/ })).toBeTruthy()
  })
})
