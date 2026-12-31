import { describe, expect, it } from 'vitest'

import { CRON_PATHS } from '@/lib/cronJobs'
import { dayBeforeWindow } from '@/lib/ticketing/dayBefore'
import { dayBeforeEmail } from '@/lib/ticketing/dayBeforeEmail'

const input = {
  siteUrl: 'https://cirque.example',
  accessToken: 'TOKEN123',
  buyerName: 'Ada <script>',
  event: {
    title: 'Night Circus',
    date: '2027-07-17T05:00:00Z',
    venue: 'The GLC',
    address: '4290 Mountain Square',
    city: 'Whistler, BC',
    mapUrl: 'https://maps.example/?a=1&b=2',
  },
  tickets: [
    { code: 'AAAAAAAAAAAAAAAAAAAA', tierName: 'Early bird' },
    { code: 'BBBBBBBBBBBBBBBBBBBB', tierName: 'Early bird' },
  ],
  supportEmail: 'hello@cirque.example',
}

// July dates: Whistler is 7 hours behind UTC then, in every version of the time zone data.
describe('dayBeforeWindow', () => {
  it('is open from noon until 9 PM in Whistler, for events the next day there', () => {
    const open = {
      opens: '2027-07-15T19:00:00.000Z',
      eventsFrom: '2027-07-16T07:00:00.000Z',
      eventsBefore: '2027-07-17T07:00:00.000Z',
    }
    expect(dayBeforeWindow(new Date('2027-07-15T18:59:59Z'))).toBeNull()
    expect(dayBeforeWindow(new Date('2027-07-15T19:00:00Z'))).toEqual(open)
    // Already the 16th in UTC, still the 15th in Whistler.
    expect(dayBeforeWindow(new Date('2027-07-16T03:59:00Z'))).toEqual(open)
    expect(dayBeforeWindow(new Date('2027-07-16T04:00:00Z'))).toBeNull()
  })

  it('carries on over the end of a month', () => {
    expect(dayBeforeWindow(new Date('2027-07-31T20:00:00Z'))?.eventsFrom).toBe('2027-08-01T07:00:00.000Z')
  })
})

describe('dayBeforeEmail', () => {
  it('leads with door time and venue, then the tickets', () => {
    const { subject, html, text } = dayBeforeEmail(input)
    expect(subject).toBe('Tomorrow: Night Circus, doors 10 PM')
    for (const part of ['Doors 10 PM', 'The GLC', '4290 Mountain Square, Whistler, BC']) {
      expect(html).toContain(part)
      expect(text).toContain(part)
    }
    expect(html).toContain('href="https://maps.example/?a=1&amp;b=2"')
    expect(html.match(/<img /g)).toHaveLength(2)
    expect(html).toContain('Your 2 tickets are below')
    expect(html).toContain('https://cirque.example/tickets/order/TOKEN123')
    expect(text).toContain('Ticket 2 (Early bird): BBBBBBBBBBBBBBBBBBBB')
  })

  it('escapes names, and copes with no venue', () => {
    expect(dayBeforeEmail(input).html).not.toContain('<script>')
    const bare = dayBeforeEmail({ ...input, event: { title: 'Pop up', date: input.event.date }, tickets: input.tickets.slice(0, 1) })
    expect(bare.html).toContain('Your ticket is below')
    expect(bare.html).not.toContain('Get directions')
    expect(bare.html + bare.text).not.toMatch(/undefined|null/)
  })
})

it('the hourly job sends them', () => {
  expect(CRON_PATHS).toContain('/api/cron/day-before')
})
