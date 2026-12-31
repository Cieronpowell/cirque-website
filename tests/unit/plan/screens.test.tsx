import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CrewSheet } from '@/components/plan/CrewSheet'
import { Forecast } from '@/components/plan/Forecast'
import { RunSheet } from '@/components/plan/RunSheet'
import { startingPlan, type MoneyPlan } from '@/lib/plan/money'
import type { RunItem } from '@/lib/plan/runSheet'
import type { ForecastData, RunSheetData } from '@/lib/plan/store'

type Call = { url: string; body: { value?: unknown; rev?: number; on?: boolean } }
let calls: Call[]
let reply: (call: Call) => { status?: number; body?: unknown } | 'offline'

beforeEach(() => {
  vi.useFakeTimers()
  calls = []
  reply = (c) => ({ body: { ok: true, rev: (c.body.rev ?? 0) + 1 } })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const call = { url, body: init?.body ? JSON.parse(String(init.body)) : {} }
      calls.push(call)
      const r = reply(call)
      if (r === 'offline') throw new TypeError('Failed to fetch')
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status ?? 200 })
    }),
  )
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Lets the wait before saving, and the save itself, finish. */
const settle = (ms = 1000) => act(() => vi.advanceTimersByTimeAsync(ms))
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

const items: RunItem[] = [
  { id: 'l', kind: 'job', title: 'Load in', start: -240, length: 0 },
  { id: 'r', kind: 'set', title: 'Ruffneck', start: 0, length: 120 },
  { id: 's', kind: 'set', title: 'Suski', start: 120, length: 120 },
]
const sheet = (over: Partial<RunSheetData> = {}): RunSheetData => ({
  eventId: 5,
  night: { title: 'Night', date: '2027-01-19T06:00:00Z', clock: 1320, end: 240, where: 'Après Après' },
  names: ['Ruffneck', 'Suski'],
  venueNotes: { loadIn: 'Back door', curfew: '' },
  items,
  rev: 3,
  shareKey: null,
  ...over,
})
const saved = () => calls.at(-1)!.body.value as RunItem[]

describe('Run sheet', () => {
  it('fills itself in from the lineup and saves', async () => {
    render(<RunSheet data={sheet({ items: [], rev: 0 })} siteUrl="https://x.test" at={-5000} />)
    click('Fill it in from the lineup')
    expect(within(screen.getByTestId('run-sheet')).getByText('Suski')).toBeTruthy()
    expect(screen.getByText(/music from doors to close/)).toBeTruthy()
    await settle()
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ url: '/api/run-sheet/5', body: { rev: 0 } })
    expect(screen.getByText('Saved')).toBeTruthy()
  })

  it('changes a set, moves what follows, and can undo it', async () => {
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={-5000} />)
    click(/Ruffneck/)
    type('Minutes', '90')
    click('Done')
    await settle()
    expect(saved().map((i) => [i.title, i.start, i.length])).toEqual([['Load in', -240, 0], ['Ruffneck', 0, 90], ['Suski', 90, 120]])
    expect(screen.getByTestId('problems').textContent).toContain('No music for the last 30 min')
    click('Undo')
    await settle()
    expect(saved()).toEqual(items)
    expect(calls.map((c) => c.body.rev)).toEqual([3, 4])
  })

  it('will not add a line with no name', () => {
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={-5000} />)
    click('Add a job')
    click('Done')
    expect(screen.getByRole('alert').textContent).toBe('What needs doing?')
    type('What needs doing', 'Lock the bar')
    type('Time', '02:15')
    click('Done')
    expect(within(screen.getByTestId('run-sheet')).getByText('2:15 AM')).toBeTruthy()
  })

  it('opens on what is playing during the night, and handles running late', async () => {
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={100} />)
    const now = screen.getByTestId('now')
    expect(now.textContent).toContain('Ruffneck')
    expect(now.textContent).toContain('20 min left')
    click('+15 min')
    expect(now.textContent).toContain('finishes 12:15 AM')
    expect(screen.getByRole('alert').textContent).toContain('15 min after closing at 2 AM')
    click('Trim the sets left to finish on time')
    expect(screen.queryByRole('alert')).toBeNull()
    await settle()
    expect(saved().map((i) => [i.title, i.start, i.length])).toEqual([['Load in', -240, 0], ['Ruffneck', 0, 135], ['Suski', 135, 105]])
  })

  it('ticks off a job', async () => {
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={-200} />)
    expect(screen.getByTestId('jobs').textContent).toContain('due 40 min ago')
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByText('Jobs: all done')).toBeTruthy()
    await settle()
    expect(saved()[0].done).toBe(true)
  })

  it('shows the other version when someone else saved first', async () => {
    const theirs = [{ ...items[1], title: 'Their change' }]
    reply = () => ({ status: 409, body: { value: theirs, rev: 9 } })
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={-200} />)
    fireEvent.click(screen.getByRole('checkbox'))
    await settle()
    expect(screen.getByText(/Someone else changed this/)).toBeTruthy()
    click('Plan')
    expect(screen.getByText('Their change')).toBeTruthy()
    expect(calls).toHaveLength(1)
  })

  it('keeps a change made with no signal, and saves it when it can', async () => {
    reply = () => 'offline'
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={-200} />)
    fireEvent.click(screen.getByRole('checkbox'))
    await settle()
    expect(screen.getByText(/No connection/)).toBeTruthy()
    reply = () => ({ body: { ok: true, rev: 4 } })
    await settle(6000)
    expect(screen.getByText('Saved')).toBeTruthy()
    expect(saved()[0].done).toBe(true)
  })

  it('picks up changes from another phone', async () => {
    reply = () => ({ body: { value: [{ ...items[1], title: 'New headliner' }], rev: 4 } })
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={10} />)
    await settle(16_000)
    expect(screen.getByTestId('now').textContent).toContain('New headliner')
  })

  it('takes Undo away once another phone has changed the sheet', async () => {
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={-200} />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.getByText('Saving…')).toBeTruthy()
    await settle()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy()
    reply = () => ({ body: { value: items, rev: 9 } })
    await settle(16_000)
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('makes a crew link and turns it off', async () => {
    reply = (c) => ({ body: { key: c.body.on ? 'abc' : null } })
    render(<RunSheet data={sheet()} siteUrl="https://x.test" at={-5000} />)
    expect(screen.getByText(/Anyone with the link can read the names and notes/)).toBeTruthy()
    click('Make a crew link')
    await settle()
    expect(screen.getByRole('link', { name: 'https://x.test/run/abc' })).toBeTruthy()
    click('Turn it off')
    await settle()
    expect(screen.queryByRole('link')).toBeNull()
    expect(calls.map((c) => c.body.on)).toEqual([true, false])
  })
})

describe('Crew sheet', () => {
  it('tells a DJ when they are on', () => {
    const { rerender } = render(<CrewSheet date="2027-01-19T06:00:00Z" clock={1320} items={items} at={60} />)
    expect(screen.getByTestId('crew-now').textContent).toContain('Ruffneck')
    click('Suski')
    expect(screen.getByRole('status').textContent).toBe('Suski: you’re on at 12 AM, in 1h.')
    rerender(<CrewSheet date="2027-01-19T06:00:00Z" clock={1320} items={items} at={130} />)
    expect(screen.getByRole('status').textContent).toBe('You’re on now, until 2 AM.')
    rerender(<CrewSheet date="2027-01-19T06:00:00Z" clock={1320} items={items} at={250} />)
    expect(screen.getByRole('status').textContent).toBe('Nothing left for Suski.')
  })

  it('asks for the newest sheet while it is open', async () => {
    const refresh = vi.fn()
    render(<CrewSheet date="2027-01-19T06:00:00Z" clock={1320} items={items} at={0} refresh={refresh} />)
    await settle(61_000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })
})

const tiers = [{ name: 'Early', price: 20, capacity: 300 }]
const money = (over: Partial<ForecastData> = {}, plan: Partial<MoneyPlan> = {}): ForecastData => ({
  eventId: 5,
  title: 'Night',
  ended: false,
  tiers,
  bookingFee: 0,
  actuals: { sold: 0, income: 0, fees: 0, logged: {} },
  result: { ticketIncome: 0, otherIncome: 0, fees: 0, costs: 0, profit: 0 },
  plan: { ...startingPlan({ venueCapacity: 300, tiers }), doorShare: 0, ...plan },
  rev: 0,
  ...over,
})
const verdict = () => screen.getByTestId('verdict').textContent

describe('Forecast', () => {
  it('asks for costs first, then says how many people it needs', async () => {
    render(<Forecast data={money()} />)
    expect(verdict()).toContain('What will this night cost?')
    // $20 less 2.8% and 30c is $19.14 a ticket: 105 of them cover $2,000.
    type('Amount for DJ fees', '2000')
    expect(verdict()).toContain('You need 105 people to cover the costs')
    await settle()
    expect((calls[0].body.value as MoneyPlan).costs[0].amount).toBe(2000)
  })

  it('shows a loss below break-even and a profit above it', () => {
    render(<Forecast data={money({}, { costs: [{ id: 'a', label: 'DJs', category: 'artists', kind: 'flat', amount: 2000 }] })} />)
    const slide = (n: number) => fireEvent.change(screen.getByRole('slider'), { target: { value: String(n) } })
    slide(100)
    expect(screen.getByTestId('profit').textContent).toBe('$86 loss')
    slide(200)
    expect(screen.getByTestId('profit').textContent).toBe('$1,828 profit')
  })

  it('tries other prices without saving them', async () => {
    render(<Forecast data={money({}, { costs: [{ id: 'a', label: 'DJs', category: 'artists', kind: 'flat', amount: 2000 }] })} />)
    click('+$5')
    expect(verdict()).toContain('You need 84 people')
    click('Reset')
    expect(verdict()).toContain('You need 105 people')
    await settle()
    expect(calls).toEqual([])
  })

  it('counts down from real sales', () => {
    const actuals = { sold: 40, income: 80_000, fees: 3440, logged: { artists: 200_000 } }
    render(<Forecast data={money({ actuals })} />)
    expect(verdict()).toContain('40 sold so far. 65 to go.')
  })

  it('says so when a full room is not enough', () => {
    render(<Forecast data={money({}, { costs: [{ id: 'a', label: 'DJs', category: 'artists', kind: 'flat', amount: 50_000 }] })} />)
    expect(verdict()).toContain('A full room wouldn’t cover this')
  })

  it('only takes a new room size once it is typed', () => {
    render(<Forecast data={money()} />)
    type('Room holds', '2')
    expect(screen.getByRole('slider').getAttribute('max')).toBe('300')
    type('Room holds', '250')
    fireEvent.blur(screen.getByLabelText('Room holds'))
    expect(screen.getByRole('slider').getAttribute('max')).toBe('250')
  })

  it('compares the plan with what happened once it is over', () => {
    const result = { ticketIncome: 300_000, otherIncome: 50_000, fees: 9000, costs: 210_000, profit: 131_000 }
    render(<Forecast data={money({ ended: true, result }, { costs: [{ id: 'a', label: 'DJs', category: 'artists', kind: 'flat', amount: 2000 }] })} />)
    const rows = within(screen.getByTestId('how-it-went')).getAllByRole('row').map((r) => r.textContent)
    expect(rows).toContain('Costs−$2,000−$2,100')
    expect(rows).toContain('Left over$2,019$1,310')
  })
})
