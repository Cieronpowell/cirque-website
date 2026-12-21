import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { EventWizard } from '@/components/admin/EventWizard'
import { wallTimeToIso } from '@/lib/format'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const djs = [
  { id: 3, name: 'Ringmaster Rae', meta: 'Resident · House' },
  { id: 4, name: 'Big Top Collective', meta: 'Breaks' },
]

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

const garfs = { id: 8, name: "Garfinkel's", meta: 'Whistler, BC' }
const glc = { id: 9, name: 'The GLC', meta: 'Whistler, BC · holds 300' }

function fillStepOne() {
  type(/What's it called/, 'Sawdust Session')
  type(/Doors open/, '2027-01-10T22:00')
}

afterEach(() => {
  vi.restoreAllMocks()
  push.mockReset()
})

describe('EventWizard', () => {
  it("won't move on until the basics are filled in", () => {
    render(<EventWizard djs={djs} venues={[garfs, glc]} />)
    click('The GLC')
    expect(screen.getByRole('button', { name: 'The GLC' }).getAttribute('aria-pressed')).toBe('true')
    click('Next: Lineup')
    expect(screen.getByText('Give the event a name.')).toBeTruthy()
    expect(screen.getByText('Pick when doors open.')).toBeTruthy()
    fillStepOne()
    click('Next: Lineup')
    expect(screen.getByLabelText('Find a DJ')).toBeTruthy()
  })

  it('builds a lineup from existing DJs and a new one, in running order', () => {
    render(<EventWizard djs={djs} venues={[]} />)
    fillStepOne()
    click('Next: Lineup')
    type('Find a DJ', 'big')
    click('Add Big Top Collective')
    expect(screen.queryByRole('button', { name: 'Add Ringmaster Rae' })).toBeNull()
    type('Find a DJ', '')
    click('Add Ringmaster Rae')
    click(/They're new/)
    type('DJ name', 'Okapi')
    click('Add to lineup')
    click('Move Ringmaster Rae earlier')
    const names = within(screen.getByRole('list', { name: 'Lineup' }))
      .getAllByRole('listitem')
      .map((li) => li.querySelector('strong')?.textContent)
    expect(names).toEqual(['Ringmaster Rae', 'Big Top Collective', 'Okapi'])
    expect(screen.getByRole('button', { name: 'Ringmaster Rae added' })).toHaveProperty('disabled', true)
  })

  it('sends the whole event and opens its overview', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, id: 42 }), { status: 201 }))
    render(<EventWizard djs={djs} venues={[garfs]} />)
    fillStepOne()
    click("Garfinkel's")
    click('Next: Lineup')
    click('Add Ringmaster Rae')
    click('Next: Tickets')
    type('Price (CAD)', '20')
    type('How many', '50')
    type('Limit per person (optional)', '1')
    click('Next: Check and publish')
    expect(screen.getByText('Early bird $20 (50, max 1 each)')).toBeTruthy()
    // The Check step shows the night in Whistler time.
    expect(screen.getByText(/January 10, 2027.*10:00/)).toBeTruthy()
    click('Put it on the website')

    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/collections/events/42/overview'))
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/admin/new-event')
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({
      title: 'Sawdust Session',
      venue: { id: 8 },
      category: 'club-nights',
      lineup: [{ id: 3 }],
      tickets: { mode: 'tiers', tiers: [{ name: 'Early bird', price: 20, capacity: 50, maxPerBuyer: 1 }] },
      publish: true,
    })
    // Sent as the instant of 10 p.m. in Whistler, not in the browser's zone.
    const sent = JSON.parse(String((init as RequestInit).body)).date
    expect(sent).toBe(wallTimeToIso('2027-01-10T22:00'))
  })

  it('reads the times as Whistler time from a browser in another zone', async () => {
    const before = process.env.TZ
    process.env.TZ = 'Asia/Tokyo'
    try {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, id: 9 }), { status: 201 }))
      render(<EventWizard djs={djs} venues={[garfs]} />)
      fillStepOne()
      click("Garfinkel's")
      click('Next: Lineup')
      click('Add Ringmaster Rae')
      click('Next: Tickets')
      fireEvent.click(screen.getByRole('radio', { name: /Not on sale yet/ }))
      click('Next: Check and publish')
      expect(screen.getByText(/January 10, 2027.*10:00/)).toBeTruthy()
      click('Save as draft')
      await waitFor(() => expect(fetchMock).toHaveBeenCalled())
      const sent = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body)).date
      const hourInWhistler = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', hour: 'numeric', hourCycle: 'h23' }).format(new Date(sent))
      expect(hourInWhistler).toBe('22')
    } finally {
      process.env.TZ = before
    }
  })

  it('goes back to the step with a problem the server found', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: false, errors: { title: 'Give the event a name.' } }), { status: 400 }))
    render(<EventWizard djs={djs} venues={[]} />)
    fillStepOne()
    click('Next: Lineup')
    click('Next: Tickets')
    fireEvent.click(screen.getByRole('radio', { name: /Not on sale yet/ }))
    click('Save as draft')
    await waitFor(() => expect(screen.getByText('Give the event a name.')).toBeTruthy())
    expect(screen.getByLabelText(/What's it called/)).toBeTruthy()
  })
})

describe('EventWizard venues', () => {
  it("starts with the venue from a venue's Add an event here", () => {
    render(<EventWizard djs={djs} venues={[garfs, glc]} initialVenueId={8} />)
    expect(screen.getByRole('button', { name: "Garfinkel's" }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'The GLC' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('adds a new venue with its name, address and capacity', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ok: true, id: 7 }), { status: 201 }))
    render(<EventWizard djs={djs} venues={[garfs]} />)
    fillStepOne()
    click('+ New venue')
    type('Venue name', 'Maxx Fish')
    type(/Capacity/, '250')
    click('Save as draft')
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body)).venue).toEqual({
      newVenue: { name: 'Maxx Fish', address: null, capacity: 250 },
    })
  })
})

describe('EventWizard with a keyboard', () => {
  const toLineup = () => {
    render(<EventWizard djs={djs} venues={[]} />)
    fillStepOne()
    click('Next: Lineup')
  }
  const lineup = () => within(screen.getByRole('list', { name: 'Lineup' })).getAllByRole('listitem').map((li) => li.querySelector('strong')?.textContent)

  it('adds a new DJ on Enter, and keeps one that was typed but not added', () => {
    toLineup()
    click(/They're new/)
    type('DJ name', 'Okapi')
    // fireEvent returns false when the page stopped the key from submitting the form.
    expect(fireEvent.keyDown(screen.getByLabelText('DJ name'), { key: 'Enter' })).toBe(false)
    expect(lineup()).toEqual(['Okapi'])

    click(/They're new/)
    type('DJ name', 'Second')
    click('Next: Tickets')
    click('Back')
    expect(lineup()).toEqual(['Okapi', 'Second'])
  })

  it('moves focus to the new step, or to the first field with a problem', () => {
    render(<EventWizard djs={djs} venues={[]} />)
    click('Next: Lineup')
    const title = screen.getByLabelText(/What's it called/)
    expect(document.activeElement).toBe(title)
    expect(document.getElementById(title.getAttribute('aria-describedby')!)?.textContent).toBe('Give the event a name.')
    fillStepOne()
    click('Next: Lineup')
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Lineup' }))
  })

  it('moves between ticket choices with the arrow keys', () => {
    toLineup()
    click('Next: Tickets')
    const radio = (name: RegExp) => screen.getByRole('radio', { name })
    radio(/Sell on our site/).focus()
    fireEvent.keyDown(radio(/Sell on our site/), { key: 'ArrowDown' })
    expect(radio(/Sold somewhere else/).getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radio(/Sold somewhere else/))
    expect(radio(/Sell on our site/).tabIndex).toBe(-1)
  })

  it('cancels to the admin home, wherever the form was opened from', () => {
    render(<EventWizard djs={djs} venues={[]} />)
    click('Cancel')
    expect(push).toHaveBeenCalledWith('/admin')
  })
})
