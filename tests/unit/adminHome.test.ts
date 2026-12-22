import { describe, expect, it } from 'vitest'

import { startOfDayIn } from '@/lib/ticketing/accounting'
import {
  HOME_ACTIONS,
  homeActions,
  comingUp,
  dateLine,
  daysUntil,
  greeting,
  lineupNames,
  monthRange,
  nameFromEmail,
  needsYou,
  nextEvents,
  nextUpLine,
  partOfDay,
  soldPercent,
  whenLabel,
  type HomeEvent,
} from '@/lib/admin/home'

// Sunday evening, Dec 20, in Whistler. Times below hold whether the tz data has BC on UTC-8 or
// on permanent daylight time (UTC-7), so the test doesn't depend on the machine's tz database.
const now = new Date('2026-12-21T03:25:00Z')
const days = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString()

const ev = (over: Partial<HomeEvent> & { id: number }): HomeEvent => ({
  title: `Event ${over.id}`,
  date: days(7),
  _status: 'published',
  image: 1,
  djs: [{ name: 'Mira Vance' }],
  lineup: [],
  ...over,
})

describe('greeting and dates', () => {
  it('greets by the time of day in Whistler, not UTC', () => {
    expect(partOfDay(now)).toBe('Evening')
    expect(partOfDay(new Date('2026-12-21T17:00:00Z'))).toBe('Morning') // 9 or 10am
    expect(partOfDay(new Date('2026-12-21T21:00:00Z'))).toBe('Afternoon') // 1 or 2pm
    expect(partOfDay(new Date('2026-12-21T10:00:00Z'))).toBe('Evening') // 2am counts as evening
  })

  it('takes a first name from the login email', () => {
    expect(nameFromEmail('cieron.powell@example.com')).toBe('Cieron')
    expect(nameFromEmail('DJ_rae+cirque@example.com')).toBe('Dj')
    expect(nameFromEmail('1234@example.com')).toBe('')
    expect(nameFromEmail(null)).toBe('')
    expect(greeting(now, 'cieron@example.com')).toBe('Evening, Cieron')
    expect(greeting(now, null)).toBe('Evening')
  })

  it('shows the Whistler date', () => {
    expect(dateLine(now)).toBe('SUNDAY 20 DECEMBER')
  })

  it('counts days by calendar day in Whistler', () => {
    expect(daysUntil('2026-12-21T05:00:00Z', now)).toBe(0) // 9pm tonight
    expect(daysUntil('2026-12-21T09:00:00Z', now)).toBe(1) // 1am tomorrow
    expect(daysUntil('2027-01-01T06:00:00Z', now)).toBe(11) // NYE 10pm
    expect(whenLabel(0)).toBe('tonight')
    expect(whenLabel(1)).toBe('tomorrow')
    expect(whenLabel(10)).toBe('in 10 days')
  })

  it('gives this month as whole Whistler days', () => {
    const m = monthRange(now)
    expect(m).toMatchObject({ from: '2026-12-01', to: '2026-12-31', name: 'December' })
    expect(m.start).toEqual(startOfDayIn('2026-12-01'))
    // Late on Jan 31 in Whistler is already Feb 1 in UTC; still January here.
    expect(monthRange(new Date('2027-02-01T06:00:00Z'))).toMatchObject({ from: '2027-01-01', to: '2027-01-31' })
    expect(monthRange(new Date('2028-02-10T12:00:00Z')).to).toBe('2028-02-29')
  })
})

describe('HOME_ACTIONS', () => {
  it('leads with Add an event and covers the daily jobs', () => {
    expect(HOME_ACTIONS[0]).toMatchObject({ title: 'Add an event', href: '/admin/new-event', primary: true })
    expect(HOME_ACTIONS.map((a) => a.href)).toEqual([
      '/admin/new-event',
      '/admin/collections/djs/create',
      '/admin/collections/galleries',
      '/admin/collections/ledger-entries/create',
      '/admin/collections/promo-codes/create',
      '/door',
    ])
  })

  it('opens the Add photos page once that feature is on', () => {
    expect(homeActions(false)).toEqual(HOME_ACTIONS)
    expect(homeActions(true).find((a) => a.title === 'Upload photos')?.href).toBe('/admin/upload-photos')
    expect(homeActions(true)).toHaveLength(HOME_ACTIONS.length)
  })
})

describe('lineupNames', () => {
  it('lists DJ profiles then other artists, skipping blanks and unpopulated ids', () => {
    expect(lineupNames({ djs: [{ name: 'A' }, 7, { name: ' ' }], lineup: [{ name: 'B' }, { name: '' }] })).toEqual(['A', 'B'])
    expect(lineupNames({})).toEqual([])
  })
})

describe('needsYou', () => {
  const base = { galleries: [], eventsWithCosts: [] as number[] }

  it('flags upcoming drafts first, with what they are missing', () => {
    const items = needsYou(
      { ...base, events: [ev({ id: 1, title: 'Afterhours', _status: 'draft', image: null, djs: [], date: '2027-01-18T06:00:00Z' })] },
      now,
    )
    expect(items).toEqual([
      {
        kind: 'Draft',
        text: "Afterhours (Jan 17) isn't on the website yet. It's missing a poster and a lineup.",
        href: '/admin/collections/events/1',
        action: 'Finish it',
      },
    ])
  })

  it('flags live events missing a poster or lineup', () => {
    const items = needsYou({ ...base, events: [ev({ id: 2, djs: [], lineup: [] }), ev({ id: 3, image: null }), ev({ id: 4 })] }, now)
    expect(items.map((i) => [i.kind, i.href, i.action])).toEqual([
      ['Missing', '/admin/collections/events/2', 'Add the lineup'],
      ['Missing', '/admin/collections/events/3', 'Fill it in'],
    ])
  })

  it('counts name-only artists as a lineup', () => {
    expect(needsYou({ ...base, events: [ev({ id: 5, djs: [], lineup: [{ name: 'Okapi' }] })] }, now)).toEqual([])
  })

  it('sends an empty gallery to the Add photos page once that feature is on', () => {
    const input = { events: [ev({ id: 6, date: '2026-12-07T05:00:00Z' })], galleries: [{ id: 60, event: 6, photos: [] }], eventsWithCosts: [6] }
    expect(needsYou({ ...input, bulkUpload: true }, now).map((i) => i.href)).toEqual(['/admin/upload-photos?gallery=60'])
  })

  it('asks for photos and costs for recently ended events', () => {
    const ended = ev({ id: 6, title: 'Winter Opening', date: '2026-12-07T05:00:00Z' })
    const items = needsYou({ events: [ended], galleries: [{ id: 60, event: 6, photos: [] }], eventsWithCosts: [] }, now)
    expect(items).toEqual([
      {
        kind: 'Photos',
        text: 'Winter Opening (Dec 6) has ended. Its gallery is empty.',
        href: '/admin/collections/galleries/60',
        action: 'Add photos',
      },
      { kind: 'Money', text: 'Winter Opening (Dec 6) has no costs logged.', href: '/admin/collections/events/6', action: 'Log costs' },
    ])
  })

  it('stays quiet once photos and costs are in, and ignores old or unpublished past events', () => {
    const done = ev({ id: 7, date: days(-3) })
    const old = ev({ id: 8, date: days(-90) })
    const pastDraft = ev({ id: 9, date: days(-3), _status: 'draft' })
    const items = needsYou(
      { events: [done, old, pastDraft], galleries: [{ id: 70, event: { id: 7 }, photos: [{}] }], eventsWithCosts: [7] },
      now,
    )
    expect(items).toEqual([])
  })

  it('links to the event when the gallery does not exist yet', () => {
    const items = needsYou({ ...base, events: [ev({ id: 10, date: days(-2) })], eventsWithCosts: [10] }, now)
    expect(items).toEqual([expect.objectContaining({ kind: 'Photos', href: '/admin/collections/events/10' })])
  })
})

describe('comingUp', () => {
  const events = [
    ev({ id: 1, title: 'NYE', date: '2027-01-01T06:00:00Z', venue: { name: 'The GLC' } }),
    ev({ id: 7, title: 'Unpopulated', date: '2027-01-30T06:00:00Z', venue: 12 }),
    ev({ id: 2, title: 'Sawdust', date: '2027-01-11T05:00:00Z' }),
    ev({ id: 3, title: 'Afterhours', date: '2027-01-18T06:00:00Z', _status: 'draft', djs: [] }),
    ev({ id: 4, title: 'Elsewhere', date: '2027-01-20T06:00:00Z', ticketUrl: 'https://ra.co/x' }),
    ev({ id: 5, title: 'Gone', date: days(-2) }),
    ev({ id: 6, title: 'Free', date: '2027-01-25T06:00:00Z' }),
  ]
  const tiers = [
    { event: 1, capacity: 200 },
    { event: { id: 1 }, capacity: 100 },
    { event: 1, capacity: 50, active: false },
    { event: 2, capacity: 10 },
  ]

  it('lists upcoming events soonest first with sold vs capacity and status', () => {
    const rows = comingUp({ events: [...events].reverse(), tiers, soldByEvent: { 1: 212, 2: 10 } }, now)
    expect(rows.map((r) => [r.title, r.sold, r.capacity, r.status])).toEqual([
      ['NYE', 212, 300, 'On sale'],
      ['Sawdust', 10, 10, 'Sold out'],
      ['Afterhours', 0, 0, 'Draft'],
      ['Elsewhere', 0, 0, 'Tickets elsewhere'],
      ['Free', 0, 0, 'No tickets yet'],
    ])
    expect(rows[0]).toMatchObject({ venue: 'The GLC', lineup: ['Mira Vance'], href: '/admin/collections/events/1' })
    expect(rows[2].lineup).toEqual([])
  })

  it('shows a venue name only when the venue is loaded', () => {
    const rows = comingUp({ events, tiers, soldByEvent: {} }, now, 10)
    expect(rows.find((r) => r.title === 'Unpopulated')?.venue).toBe('')
  })

  it('has the same events, in the same order, as nextEvents (which picks whose tickets to count)', () => {
    const picked = nextEvents(events, now).map((e) => e.id)
    expect(picked).toEqual([1, 2, 3, 4, 6])
    expect(comingUp({ events, tiers, soldByEvent: {} }, now).map((r) => r.id)).toEqual(picked.map(String))
  })

  it('keeps to the limit', () => {
    expect(comingUp({ events, tiers, soldByEvent: {} }, now, 2)).toHaveLength(2)
  })

  it('builds the next-up line', () => {
    const [first] = comingUp({ events, tiers, soldByEvent: { 1: 212 } }, now)
    expect(nextUpLine(first, now)).toEqual({ title: 'NYE', href: '/admin/collections/events/1', rest: ', in 11 days. 212 of 300 tickets sold.' })
    const noTickets = comingUp({ events: events.filter((e) => e.title === 'Free'), tiers: [], soldByEvent: {} }, now)[0]
    expect(nextUpLine(noTickets, now)?.rest).toBe(', in 35 days.')
    expect(nextUpLine(undefined, now)).toBeNull()
  })

  it('caps the progress bar', () => {
    expect(soldPercent(212, 300)).toBe(71)
    expect(soldPercent(5, 0)).toBe(0)
    expect(soldPercent(12, 10)).toBe(100)
  })
})
