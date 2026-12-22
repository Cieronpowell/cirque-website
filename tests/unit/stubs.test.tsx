import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EVENT_CATEGORIES } from '@/collections/Events'
import { EventStub, lineupNames, sellsTickets } from '@/components/EventStub'
import { MarqueeSign } from '@/components/MarqueeSign'
import { Ticker } from '@/components/Ticker'
import { categoryLabel } from '@/lib/format'
import type { Dj, Event } from '@/payload-types'

const dj = { id: 7, name: 'Tightrope', slug: 'tightrope' } as Dj
const event: Event = {
  id: 1,
  title: 'The Cirque Takeover',
  slug: 'cirque-takeover',
  date: '2027-02-06T22:00:00-08:00',
  venue: { id: 7, name: 'The GLC', slug: 'the-glc', city: 'Whistler, BC', updatedAt: '', createdAt: '' },
  city: 'Whistler, BC',
  category: 'club-nights',
  djs: [dj, 99],
  lineup: [{ name: 'Fire Dancers' }],
  updatedAt: '',
  createdAt: '',
}

describe('EventStub', () => {
  it('prints the date stub, category, venue, title and lineup, linking to the event', () => {
    render(<EventStub event={event} />)
    const link = screen.getByTestId('event-card')
    expect(link.getAttribute('href')).toBe('/events/cirque-takeover')
    expect(link.className).toContain('stub')
    expect(screen.getByText('06')).toBeTruthy()
    expect(screen.getByText('Underground · The GLC')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'The Cirque Takeover' })).toBeTruthy()
    expect(screen.getByText('Tightrope · Fire Dancers')).toBeTruthy()
  })

  it('can nest its title under a month heading', () => {
    render(<EventStub event={event} headingLevel={4} />)
    expect(screen.getByRole('heading', { level: 4, name: 'The Cirque Takeover' })).toBeTruthy()
  })

  it('says Tickets only when the event sells them', () => {
    const { rerender } = render(<EventStub event={event} />)
    expect(screen.getAllByText('Details →')).toHaveLength(2)
    rerender(<EventStub event={{ ...event, ticketUrl: 'https://example.com' }} />)
    expect(screen.getAllByText('Tickets →')).toHaveLength(2)
  })

  it('prints past shows with a muted stub and no ticket call to action', () => {
    render(<EventStub event={{ ...event, ticketUrl: 'https://example.com' }} past />)
    expect(screen.queryByText('Tickets →')).toBeNull()
    expect(screen.getByTestId('event-card').getAttribute('data-past')).toBe('true')
  })

  it('falls back to the city when there is no venue', () => {
    render(<EventStub event={{ ...event, venue: null }} />)
    expect(screen.getByText('Underground · Whistler, BC')).toBeTruthy()
  })
})

describe('lineupNames and sellsTickets', () => {
  it('lists populated DJs then name-only artists, skipping unpopulated ids', () => {
    expect(lineupNames(event)).toEqual(['Tightrope', 'Fire Dancers'])
  })
  it('counts our own ticket tiers as selling tickets', () => {
    expect(sellsTickets({ ticketUrl: null, ticketTiers: { docs: [1] } })).toBe(true)
    expect(sellsTickets({ ticketUrl: null, ticketTiers: { docs: [] } })).toBe(false)
  })
})

describe('categoryLabel', () => {
  it('has a label for every event category', () => {
    for (const c of EVENT_CATEGORIES) expect(categoryLabel(c.value)).not.toBe('Event')
    expect(categoryLabel(undefined)).toBe('Event')
  })
})

describe('Ticker', () => {
  const items = [
    { text: 'Tickets on sale', href: '/events/takeover' },
    { text: 'Sign up for presale', href: '/signup' },
  ]
  it('reads each item once to screen readers, though it is printed twice for the loop', () => {
    render(<Ticker items={items} label="News from the Cirque" />)
    const band = screen.getByRole('region', { name: 'News from the Cirque' })
    expect(band.querySelectorAll('li')).toHaveLength(4)
    expect(band.querySelectorAll('li[aria-hidden="true"]')).toHaveLength(2)
  })
  it('links each item, and keeps the keyboard out of the second copy', () => {
    render(<Ticker items={items} />)
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/events/takeover', '/signup'])
    const copies = [...document.querySelectorAll('li[aria-hidden="true"] a')]
    expect(copies.map((a) => [a.getAttribute('href'), a.getAttribute('tabindex')])).toEqual([['/events/takeover', '-1'], ['/signup', '-1']])
  })
  it('renders nothing with no items', () => {
    const { container } = render(<Ticker items={[]} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('MarqueeSign', () => {
  it('frames its content with decorative bulbs top and bottom', () => {
    const { container } = render(<MarqueeSign bulbs={5}>The Cirque</MarqueeSign>)
    expect(container.querySelectorAll('[aria-hidden="true"] > span')).toHaveLength(10)
    expect(screen.getByText('The Cirque')).toBeTruthy()
  })
})
