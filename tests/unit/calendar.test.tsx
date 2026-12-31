import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { AddToCalendar } from '@/components/AddToCalendar'
import { calendarFile, calendarLinks } from '@/lib/calendar'
import { ticketEmail } from '@/lib/ticketing/email'

const site = 'https://cirque.example'
const event = {
  id: 7,
  slug: 'night-circus',
  title: 'Night Circus; Smoke, Mirrors',
  date: '2027-07-17T05:00:00.000Z',
  endDate: '2027-07-17T09:30:00.000Z',
  summary: 'Line one\nBEGIN:VALARM',
  updatedAt: '2027-07-01T12:00:00.000Z',
  venue: { id: 1, name: 'The GLC', address: '4290 Mountain Square', city: 'Whistler, BC' },
}
/** Joins folded lines back together, as a calendar app does. */
const lines = (file: string) => file.replace(/\r\n /g, '').split('\r\n')

afterEach(cleanup)

describe('calendarFile', () => {
  it('has the time, place and a link, and the same id every time', () => {
    const file = lines(calendarFile(site, event))
    expect(file).toEqual(
      expect.arrayContaining([
        'UID:event-7@cirque.example',
        'DTSTAMP:20270701T120000Z',
        'DTSTART:20270717T050000Z',
        'DTEND:20270717T093000Z',
        'LOCATION:The GLC\\, 4290 Mountain Square\\, Whistler\\, BC',
        'URL:https://cirque.example/events/night-circus',
      ]),
    )
    expect(lines(calendarFile(site, { ...event, title: 'Renamed' }))).toContain('UID:event-7@cirque.example')
  })

  it('escapes text so it cannot add lines of its own', () => {
    const file = lines(calendarFile(site, event))
    expect(file).toContain('SUMMARY:Night Circus\\; Smoke\\, Mirrors')
    expect(file).toContain('DESCRIPTION:Line one\\nBEGIN:VALARM\\n\\nhttps://cirque.example/events/night-circus')
    expect(file.filter((l) => l.startsWith('BEGIN:'))).toEqual(['BEGIN:VCALENDAR', 'BEGIN:VEVENT'])
  })

  it('gives an event with no end four hours, and leaves out a missing place', () => {
    const file = calendarFile(site, { ...event, endDate: null, venue: null })
    expect(file).toContain('DTEND:20270717T090000Z')
    expect(file).not.toContain('LOCATION')
  })

  it('keeps every line within 75 bytes without breaking a character', () => {
    const title = '🎪é'.repeat(60)
    const file = calendarFile(site, { ...event, title })
    for (const line of file.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(lines(file)).toContain(`SUMMARY:${title}`)
  })
})

describe('calendar links', () => {
  it('fills in Google with the same details', () => {
    const url = new URL(calendarLinks(site, event)!.google)
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      action: 'TEMPLATE',
      text: 'Night Circus; Smoke, Mirrors',
      dates: '20270717T050000Z/20270717T093000Z',
      details: 'https://cirque.example/events/night-circus',
      location: 'The GLC, 4290 Mountain Square, Whistler, BC',
    })
  })

  it('shows both choices on the page', () => {
    render(<AddToCalendar event={event} />)
    expect(screen.getByRole('link', { name: 'Apple or Outlook' }).getAttribute('href')).toMatch(/\/events\/night-circus\/calendar$/)
    expect(screen.getByRole('link', { name: 'Google' }).getAttribute('href')).toContain('calendar.google.com')
  })

  it('go in the ticket email only when asked for', () => {
    const input = {
      siteUrl: site, orderNumber: 'CQ-1', accessToken: 'T', buyerName: 'Ada', event, tickets: [], totalCents: 0, refundPolicy: '',
    }
    const mail = (calendar: ReturnType<typeof calendarLinks>) => ticketEmail({ ...input, event: { title: event.title, date: event.date }, calendar })
    expect(mail(null).html + mail(null).text).not.toContain('calendar')
    expect(mail(calendarLinks(site, event)).html).toContain('href="https://cirque.example/events/night-circus/calendar"')
    expect(mail(calendarLinks(site, event)).text).toContain('https://cirque.example/events/night-circus/calendar')
  })
})
