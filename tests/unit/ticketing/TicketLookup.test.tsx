import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { TicketLookup } from '@/components/tickets/TicketLookup'

const ticket = (id: string, status: string) => ({ id, name: `Fan ${id}`, email: 'f•••@example.com', tier: 'GA', status })

function answer(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => body }))
}
function search(query: string) {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } })
  fireEvent.click(screen.getByRole('button', { name: 'Find' }))
}

afterEach(() => vi.unstubAllGlobals())

describe('TicketLookup', () => {
  it('searches the chosen event, and only offers to let in tickets that are still good', async () => {
    answer(200, { tickets: [ticket('1', 'valid'), ticket('2', 'checked-in'), ticket('3', 'void')], more: false })
    render(<TicketLookup eventId="9" onLetIn={vi.fn()} onLetInGuest={vi.fn()} />)
    search('fan')
    expect(await screen.findByText('3 tickets found.')).toBeTruthy()
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)).toEqual({ query: 'fan', eventId: '9' })
    expect(screen.getAllByRole('button', { name: /^Let in/ })).toHaveLength(1)
    expect(screen.getByText('Already in')).toBeTruthy()
    expect(screen.getByText('Void')).toBeTruthy()
  })

  it("keeps the button when the ticket couldn't be checked, so it can be tried again", async () => {
    answer(200, { tickets: [ticket('1', 'valid')], more: false })
    const onLetIn = vi.fn().mockResolvedValue({ result: 'unknown' })
    render(<TicketLookup eventId="9" onLetIn={onLetIn} onLetInGuest={vi.fn()} />)
    search('fan')
    fireEvent.click(await screen.findByRole('button', { name: 'Let in Fan 1, GA' }))
    expect(onLetIn).toHaveBeenCalledWith('1')
    expect(await screen.findByRole('button', { name: 'Let in Fan 1, GA' })).toBeTruthy()
  })

  it('mentions the guest list only when it is on', async () => {
    answer(200, { tickets: [], guests: [], more: false })
    const { rerender } = render(<TicketLookup eventId="9" onLetIn={vi.fn()} onLetInGuest={vi.fn()} />)
    expect(screen.queryByText(/Guest list/)).toBeNull()
    rerender(<TicketLookup eventId="9" guestList onLetIn={vi.fn()} onLetInGuest={vi.fn()} />)
    expect(screen.getByText(/Guest list, or no QR code/)).toBeTruthy()
    search('fan')
    expect(await screen.findByText(/No tickets or guests found/)).toBeTruthy()
    // The guest list alone: nothing about tickets, QR codes or emails.
    rerender(<TicketLookup eventId="9" lookup={false} guestList onLetIn={vi.fn()} onLetInGuest={vi.fn()} />)
    expect(screen.getByLabelText('On the guest list? Find them by name')).toBeTruthy()
    search('fan')
    expect(await screen.findByText('No guests found for this event. Check the spelling.')).toBeTruthy()
  })

  it('lets a group in one at a time or all at once, and keeps count', async () => {
    const guests = [
      { id: '7', name: 'Alex Roy', note: 'with DJ Nova', size: 3, arrived: 0 },
      { id: '8', name: 'Alexa Lin', note: '', size: 1, arrived: 1 },
    ]
    answer(200, { tickets: [ticket('1', 'valid')], guests, more: false })
    const onLetInGuest = vi
      .fn()
      .mockResolvedValueOnce({ result: 'ok', arrived: 1 })
      .mockResolvedValueOnce({ result: 'unknown' })
      .mockResolvedValueOnce({ result: 'ok', arrived: 3 })
    render(<TicketLookup eventId="9" onLetIn={vi.fn()} onLetInGuest={onLetInGuest} />)
    search('ale')
    expect(await screen.findByText('2 guests and 1 ticket found.')).toBeTruthy()
    expect(screen.getByText('with DJ Nova')).toBeTruthy()
    expect(screen.getAllByText('Already in')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Let in 1 for Alex Roy' }))
    expect(await screen.findByText('Guest list · 1 of 3 in')).toBeTruthy()
    // One that couldn't be checked leaves the count alone.
    fireEvent.click(screen.getByRole('button', { name: 'Let in all 2 for Alex Roy' }))
    await vi.waitFor(() => expect(onLetInGuest).toHaveBeenCalledTimes(2))
    fireEvent.click(screen.getByRole('button', { name: 'Let in all 2 for Alex Roy' }))
    expect(await screen.findByText('Guest list · 3 of 3 in')).toBeTruthy()
    expect(onLetInGuest.mock.calls).toEqual([['7', 1], ['7', 2], ['7', 2]])
    expect(screen.getAllByText('Already in')).toHaveLength(2)
  })

  it.each([
    ['nothing matches', () => answer(200, { tickets: [], more: false }), 'No tickets found'],
    ['there are too many', () => answer(200, { tickets: [ticket('1', 'valid')], more: true }), 'Type more'],
    ['the search is too short', () => answer(400, { error: 'Type at least 2 letters.' }), 'Type at least 2 letters.'],
    ['the login ran out', () => answer(401, {}), 'log in again'],
    ['there is no signal', () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline'))), 'No connection'],
  ])('explains when %s', async (_, setUp, message) => {
    setUp()
    render(<TicketLookup eventId="9" onLetIn={vi.fn()} onLetInGuest={vi.fn()} />)
    search('fan')
    expect(await screen.findByText(new RegExp(message))).toBeTruthy()
  })
})
