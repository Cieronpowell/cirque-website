import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RunSheet } from '@/components/plan/RunSheet'
import { TonightPanel } from '@/components/plan/TonightPanel'
import type { Tonight } from '@/lib/plan/tonight'

const DATE = '2027-01-19T06:00:00.000Z' // 10 PM in Whistler
const tonight: Tonight = {
  eventId: 5,
  date: DATE,
  clock: 1320,
  end: 240,
  sets: [
    { title: 'Ruffneck', start: 0, length: 120 },
    { title: 'Suski', start: 120, length: 120 },
  ],
  rides: [
    { name: 'Test Taxi', details: 'All night', phone: '604-555-0123' },
    { name: 'Night buses', link: 'https://example.com/buses' },
  ],
}
let answer: () => Response | Promise<Response>

/** Shows the panel with the clock at this many minutes after doors. */
const show = async (at: number, over: Partial<Tonight> = {}) => {
  vi.setSystemTime(Date.parse(DATE) + at * 60_000)
  render(<TonightPanel tonight={{ ...tonight, ...over }} at={at} />)
  await act(() => vi.advanceTimersByTimeAsync(0))
}
const wait = (minutes: number) => act(() => vi.advanceTimersByTimeAsync(minutes * 60_000))

beforeEach(() => {
  vi.useFakeTimers()
  answer = () => Response.json({ tonight })
  vi.stubGlobal('fetch', vi.fn(async () => answer()))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Tonight panel', () => {
  it('shows who is on, who is next, the set times and the way home', async () => {
    await show(60)
    expect(screen.getByRole('region', { name: 'Tonight' })).toBeTruthy()
    expect(screen.getByTestId('on-now').textContent).toBe('On nowRuffneckUntil 12 AM')
    expect(screen.getByTestId('up-next').textContent).toBe('Next: Suski at 12 AM')
    expect(within(screen.getByTestId('set-times')).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['10 PMRuffneck', '12 AMSuski'])
    expect(screen.getByRole('link', { name: 'Call Test Taxi, 604-555-0123' }).getAttribute('href')).toBe('tel:6045550123')
    expect(screen.getByRole('link', { name: 'More info: Night buses' }).getAttribute('href')).toBe('https://example.com/buses')
  })

  it('moves on by itself as the night goes', async () => {
    await show(119)
    await wait(2)
    expect(screen.getByTestId('on-now').textContent).toContain('Suski')
    expect(screen.queryByTestId('up-next')).toBeNull()
  })

  it('picks up a set that runs late', async () => {
    await show(100)
    answer = () => Response.json({ tonight: { ...tonight, sets: [{ title: 'Ruffneck', start: 0, length: 135 }, { title: 'Suski', start: 135, length: 105 }] } })
    await wait(1)
    expect(fetch).toHaveBeenCalledWith('/api/tonight/5')
    expect(screen.getByTestId('on-now').textContent).toContain('Until 12:15 AM')
  })

  it('keeps what it has when there is no signal or the site has a problem', async () => {
    await show(60)
    answer = () => Promise.reject(new TypeError('Failed to fetch'))
    await wait(1)
    answer = () => new Response('oops', { status: 500 })
    await wait(1)
    expect(screen.getByTestId('on-now').textContent).toContain('Ruffneck')
  })

  it('goes when the feature is switched off, or the night is long over', async () => {
    await show(60)
    answer = () => Response.json({ tonight: null })
    await wait(1)
    expect(screen.queryByTestId('tonight')).toBeNull()
  })

  it('hides itself three hours after closing even with no signal', async () => {
    answer = () => Promise.reject(new TypeError('Failed to fetch'))
    await show(419)
    expect(screen.getByTestId('tonight').textContent).toContain('Thanks for coming')
    await wait(2)
    expect(screen.queryByTestId('tonight')).toBeNull()
  })

  it('shows doors first, and copes with no set times or no rides', async () => {
    await show(-60, { sets: [] })
    expect(screen.getByText('Doors at 10 PM')).toBeTruthy()
    expect(screen.queryByText('Set times')).toBeNull()
    expect(screen.getByTestId('getting-home')).toBeTruthy()
  })

  it('leaves out Getting home when there is nothing in it', async () => {
    await show(60, { rides: [] })
    expect(screen.queryByText('Getting home')).toBeNull()
  })
})

describe('Run sheet, while the Tonight page is on', () => {
  const data = {
    eventId: 5,
    night: { title: 'Night', date: DATE, clock: 1320, end: 240, where: '' },
    names: ['Ruffneck'],
    venueNotes: { loadIn: '', curfew: '' },
    items: [{ id: 'a', kind: 'set' as const, title: 'Ruffneck', start: 0, length: 240 }],
    rev: 1,
    shareKey: null,
  }
  it.each([true, false])('tells the team what guests see: %s', (guestsSee) => {
    render(<RunSheet data={data} siteUrl="https://x.test" at={-5000} guestsSee={guestsSee} />)
    expect(screen.queryAllByText(/From 7 PM on the night, the event page shows/)).toHaveLength(guestsSee ? 1 : 0)
  })
})
