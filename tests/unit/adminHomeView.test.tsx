import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { AdminHome, HomeView } from '@/components/admin/AdminHome'
import type { HomeData } from '@/lib/admin/homeData'

const now = new Date('2026-12-21T03:25:00Z')

const data: HomeData = {
  comingUp: [
    {
      id: '1',
      href: '/admin/collections/events/1',
      title: 'Cirque NYE',
      date: '2027-01-01T06:00:00Z',
      venue: 'The GLC',
      lineup: ['Mira Vance', 'Okapi'],
      sold: 212,
      capacity: 300,
      status: 'On sale',
    },
    {
      id: '3',
      href: '/admin/collections/events/3',
      title: 'Afterhours',
      date: '2027-01-18T06:00:00Z',
      venue: '',
      lineup: [],
      sold: 0,
      capacity: 0,
      status: 'Draft',
    },
  ],
  needsYou: [{ kind: 'Draft', text: "Afterhours (Jan 17) isn't on the website yet.", href: '/admin/collections/events/3', action: 'Finish it' }],
  month: { name: 'December', ticketsSold: 40, ticketSales: 123456, profit: -5000, signups: 7 },
}

describe('HomeView', () => {
  it('greets and names the next event with its ticket count', () => {
    render(<HomeView data={data} now={now} email="cieron@example.com" />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Evening, Cieron')
    const next = screen.getByText(/Next up:/)
    expect(next.textContent).toBe('Next up: Cirque NYE, in 11 days. 212 of 300 tickets sold.')
    expect(within(next).getByRole('link').getAttribute('href')).toBe('/admin/collections/events/1')
  })

  it('shows the action cards, needs-you items, coming-up table and month stats', () => {
    render(<HomeView data={data} now={now} email="cieron@example.com" />)
    expect(screen.getByRole('link', { name: /Add an event/ }).getAttribute('href')).toBe('/admin/collections/events/create')
    expect(screen.getByRole('link', { name: /Open the door scanner/ }).getAttribute('href')).toBe('/door')

    expect(screen.getByRole('heading', { name: 'Needs you · 1' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Finish it' }).getAttribute('href')).toBe('/admin/collections/events/3')

    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[1]).getByText('Mira Vance, Okapi')).toBeTruthy()
    expect(within(rows[1]).getByText('212 / 300')).toBeTruthy()
    expect(within(rows[1]).getByText('On sale')).toBeTruthy()
    expect(within(rows[2]).getByText('No lineup yet')).toBeTruthy()
    expect(within(rows[2]).getByText('Draft')).toBeTruthy()
    expect(within(rows[2]).getByText('No tickets yet')).toBeTruthy()

    const month = screen.getByTestId('home-month')
    expect(month.textContent).toContain('40')
    expect(month.textContent).toContain('$1,234.56')
    expect(month.textContent).toContain('7')
    expect(month.textContent).toContain('Tickets sold · December')
    expect(month.textContent).toContain('New newsletter signups')
    expect(screen.getByRole('heading', { name: 'This month' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Profit so far: -\$50\.00/ }).getAttribute('href')).toBe('/admin/accounting')
    // The mockup has no second list of collections under Home.
    expect(screen.queryByText('Everything else')).toBeNull()
  })

  it('handles an empty calendar', () => {
    render(<HomeView data={{ ...data, comingUp: [], needsYou: [] }} now={now} />)
    expect(screen.getByText(/Nothing coming up yet/)).toBeTruthy()
    expect(screen.getByText('All caught up.')).toBeTruthy()
    expect(screen.getByText('No upcoming events.')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Evening')
  })
})

describe('AdminHome', () => {
  it('renders nothing for door staff or no user, without touching the database', async () => {
    const payload = new Proxy({}, { get: () => { throw new Error('should not query') } }) as never
    expect(await AdminHome({ payload, user: { role: 'door' } })).toBeNull()
    expect(await AdminHome({ payload, user: null })).toBeNull()
  })
})
