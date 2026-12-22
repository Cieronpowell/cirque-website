import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { DjOverviewBody } from '@/components/admin/DjOverviewBody'
import { EventOverviewBody } from '@/components/admin/EventOverviewBody'
import { slotLabel, splitGigs, type DjGig } from '@/lib/admin/djOverview'
import { eventChecklist, eventStage, salesTotals, tierRows, type EventOverview } from '@/lib/admin/eventOverview'
import type { Dj, Event, TicketTier } from '@/payload-types'

const now = new Date('2027-01-01T12:00:00Z')
const tier = (id: number, over: Partial<TicketTier> = {}): TicketTier => ({
  id,
  event: 1,
  name: `Tier ${id}`,
  price: 20,
  capacity: 100,
  sortOrder: id,
  updatedAt: '',
  createdAt: '',
  ...over,
})

describe('eventStage', () => {
  const base = { _status: 'published' as const, date: '2027-02-01T06:00:00Z', endDate: null, ticketUrl: null }
  it('calls an unpublished upcoming event a draft', () => {
    expect(eventStage({ ...base, _status: 'draft' }, { now, tiersOnSale: true })).toBe('draft')
  })
  it('is on sale with a tier on sale or a ticket link, otherwise just listed', () => {
    expect(eventStage(base, { now, tiersOnSale: true })).toBe('on-sale')
    expect(eventStage({ ...base, ticketUrl: 'https://x.test' }, { now, tiersOnSale: false })).toBe('on-sale')
    expect(eventStage(base, { now, tiersOnSale: false })).toBe('listed')
  })
  it('calls a past draft ended, since it can no longer go on sale', () => {
    expect(eventStage({ ...base, _status: 'draft', date: '2026-12-01T06:00:00Z' }, { now, tiersOnSale: false })).toBe('ended')
  })
  it('has ended once the end (or start) time has passed', () => {
    expect(eventStage({ ...base, date: '2026-12-31T06:00:00Z' }, { now, tiersOnSale: true })).toBe('ended')
    expect(eventStage({ ...base, date: '2026-12-31T06:00:00Z', endDate: '2027-01-02T06:00:00Z' }, { now, tiersOnSale: true })).toBe('on-sale')
  })
})

describe('tierRows', () => {
  it('counts sold tickets per tier, in selling order, with hidden tiers last', () => {
    const rows = tierRows(
      [tier(3, { active: false }), tier(2), tier(1, { capacity: 50 })],
      { '1': 50, '2': 10 },
      { '1': 50, '2': 12 },
      { now, eventStart: '2027-02-01T06:00:00Z' },
    )
    expect(rows.map((r) => [r.name, r.sold, r.state, r.percent])).toEqual([
      ['Tier 1', 50, 'sold-out', 100],
      ['Tier 2', 10, 'on-sale', 10],
      ['Tier 3', 0, 'hidden', 0],
    ])
  })
})

describe('salesTotals', () => {
  it('leaves hidden tiers out of both sold and capacity', () => {
    const rows = tierRows([tier(1, { capacity: 10 }), tier(2, { capacity: 5, active: false })], { '1': 4, '2': 3 }, { '1': 4, '2': 3 }, { now })
    expect(salesTotals(rows)).toEqual({ capacity: 10, sold: 4 })
  })
})

describe('eventChecklist', () => {
  const ev = { _status: 'draft' as const, image: null, summary: null, djs: [], lineup: [], ticketUrl: null }
  it('lists what is left before the night', () => {
    const items = eventChecklist(ev, { tierCount: 0, ended: false, photoCount: 0, expenseCount: 0 })
    expect(items.map((i) => [i.label, i.done])).toEqual([
      ['Poster and a one-line summary', false],
      ['Lineup', false],
      ['Tickets on sale or a ticket link', false],
      ['On the website', false],
    ])
  })
  it('adds photos and costs once the night has ended', () => {
    const items = eventChecklist(
      { ...ev, _status: 'published', image: 4, summary: 'Big', lineup: [{ name: 'Guest' }] },
      { tierCount: 1, ended: true, photoCount: 0, expenseCount: 2 },
    )
    expect(items.every((i) => i.done || i.label === 'Photos in the gallery')).toBe(true)
    expect(items.at(-2)).toMatchObject({ label: 'Photos in the gallery', done: false })
  })
})

describe('DJ gigs', () => {
  const gig = (id: number, date: string, endDate: string | null = null): DjGig => ({ id, title: `Night ${id}`, date, endDate, venue: 'The GLC', _status: 'published', slot: 1, ofSlots: 2 })
  it('puts the soonest gig first and the latest played first', () => {
    const { upcoming, played } = splitGigs(
      [gig(1, '2026-11-01T00:00:00Z'), gig(2, '2027-03-01T00:00:00Z'), gig(3, '2027-02-01T00:00:00Z'), gig(4, '2026-12-01T00:00:00Z')],
      now,
    )
    expect(upcoming.map((g) => g.id)).toEqual([3, 2])
    expect(played.map((g) => g.id)).toEqual([4, 1])
  })
  it('keeps a night that has started but not ended under coming up', () => {
    const { upcoming, played } = splitGigs([gig(5, '2026-12-31T20:00:00Z', '2027-01-02T06:00:00Z')], now)
    expect(upcoming.map((g) => g.id)).toEqual([5])
    expect(played).toEqual([])
  })
  it('names the set from the running order', () => {
    expect(slotLabel(1, 1)).toBe('Only DJ')
    expect(slotLabel(1, 3)).toBe('Opening set')
    expect(slotLabel(3, 3)).toBe('Closing set')
    expect(slotLabel(2, 4)).toBe('Set 2 of 4')
  })
})

const dj: Dj = { id: 7, name: 'DJ Ringmaster', slug: 'dj-ringmaster', resident: true, basedIn: 'Whistler, BC', updatedAt: '', createdAt: '' }
const event = {
  id: 1,
  title: 'Big Top Night',
  slug: 'big-top-night',
  date: '2027-02-01T06:00:00Z',
  category: 'club-nights',
  venue: { id: 4, name: 'The GLC', updatedAt: '', createdAt: '' },
  djs: [dj],
  lineup: [{ name: 'Guest Clown' }],
  _status: 'published',
  updatedAt: '',
  createdAt: '',
} as Event

describe('EventOverviewBody', () => {
  const data: EventOverview = {
    event,
    djs: [dj],
    image: null,
    stage: 'on-sale',
    tiers: [{ id: 2, name: 'Early bird', price: 25, capacity: 100, sold: 40, state: 'on-sale', percent: 40 }],
    capacity: 100,
    sold: 40,
    checkedIn: 0,
    guests: { entries: 0, people: 0, arrived: 0 },
    money: { eventId: '1', title: '', date: null, orders: 3, ticketsSold: 40, ticketSales: 100000, merchSales: 0, discounts: 0, bookingFees: 0, refunds: 0, gstCollected: 0, squareFees: 3000, otherIncome: 0, expenses: 50000, gstPaid: 0, profit: 47000 },
    entries: [{ id: 9, type: 'expense', category: 'venue', description: 'Room hire', amount: 500, date: '', updatedAt: '', createdAt: '' }],
    gallery: null,
    checklist: [{ label: 'Lineup', done: true }],
  }

  it('shows status, sales, lineup, tiers and money, each linked to its record', () => {
    render(<EventOverviewBody data={data} />)
    expect(screen.getByTestId('event-stage').textContent).toBe('On the website · on sale')
    expect(screen.getByText('40 / 100', { selector: 'strong' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'DJ Ringmaster' }).getAttribute('href')).toBe('/admin/collections/djs/7')
    expect(screen.getByRole('link', { name: 'The GLC' }).getAttribute('href')).toBe('/admin/collections/venues/4')
    expect(screen.getByText('Guest Clown')).toBeTruthy()
    const row = screen.getByTestId('tier-row')
    expect(within(row).getByRole('link', { name: 'Early bird' }).getAttribute('href')).toBe('/admin/collections/ticket-tiers/2')
    expect(within(row).getByText('40 / 100')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Room hire' }).getAttribute('href')).toBe('/admin/collections/ledger-entries/9')
    expect(screen.getByText('$470.00')).toBeTruthy()
    expect(screen.getByText('1 item')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'View on website' }).getAttribute('href')).toBe('/events/big-top-night')
  })

  it('links to the Add photos page for its gallery only once that feature is on', () => {
    const withGallery = { ...data, gallery: { id: 60, photoCount: 0 } }
    const { unmount } = render(<EventOverviewBody data={withGallery} />)
    expect(screen.queryByRole('link', { name: 'Add photos' })).toBeNull()
    unmount()
    render(<EventOverviewBody data={{ ...withGallery, bulkUpload: true }} />)
    expect(screen.getByRole('link', { name: 'Add photos' }).getAttribute('href')).toBe('/admin/upload-photos?gallery=60')
  })

  it('leaves the guest list out while the feature is off', () => {
    render(<EventOverviewBody data={{ ...data, guests: null }} />)
    expect(screen.queryByTestId('event-guests')).toBeNull()
  })

  it('shows how much of the guest list is in', () => {
    const { rerender } = render(<EventOverviewBody data={data} />)
    expect(screen.getByTestId('event-guests').textContent).toContain('No one yet')
    rerender(<EventOverviewBody data={{ ...data, guests: { entries: 12, people: 20, arrived: 7 } }} />)
    const link = within(screen.getByTestId('event-guests')).getByRole('link', { name: '7 of 20 in' })
    expect(link.getAttribute('href')).toBe('/admin/collections/guests?where[event][equals]=1')
  })

  it('has no website link for a draft', () => {
    render(<EventOverviewBody data={{ ...data, event: { ...event, _status: 'draft' }, stage: 'draft' }} />)
    expect(screen.queryByRole('link', { name: 'View on website' })).toBeNull()
  })

  it('leaves the venue out when the event has none', () => {
    render(<EventOverviewBody data={{ ...data, event: { ...event, venue: null } }} />)
    expect(screen.queryByTestId('event-venue')).toBeNull()
  })
})

describe('DjOverviewBody', () => {
  it("lists the DJ's upcoming and played nights, linked to each event's overview", () => {
    render(
      <DjOverviewBody
        data={{
          dj: { ...dj, links: { soundcloud: 'https://soundcloud.com/ring' } },
          upcoming: [{ id: 1, title: 'Big Top Night', date: '2027-02-01T06:00:00Z', endDate: null, venue: 'The GLC', _status: 'draft', slot: 1, ofSlots: 2 }],
          played: [],
          photoCount: 3,
        }}
      />,
    )
    expect(screen.getByRole('link', { name: 'Big Top Night' }).getAttribute('href')).toBe('/admin/collections/events/1/overview')
    expect(screen.getByText('The GLC · Opening set')).toBeTruthy()
    expect(screen.getByText(/Draft/)).toBeTruthy()
    expect(screen.getByText('No nights with us yet.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'SoundCloud' }).getAttribute('href')).toBe('https://soundcloud.com/ring')
  })
})
