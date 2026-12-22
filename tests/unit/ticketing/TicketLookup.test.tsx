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
    render(<TicketLookup eventId="9" onLetIn={vi.fn()} />)
    search('fan')
    expect(await screen.findByText('3 tickets found.')).toBeTruthy()
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]!.body as string)).toEqual({ query: 'fan', eventId: '9' })
    expect(screen.getAllByRole('button', { name: /^Let in/ })).toHaveLength(1)
    expect(screen.getByText('Already in')).toBeTruthy()
    expect(screen.getByText('Void')).toBeTruthy()
  })

  it("keeps the button when the ticket couldn't be checked, so it can be tried again", async () => {
    answer(200, { tickets: [ticket('1', 'valid')], more: false })
    const onLetIn = vi.fn().mockResolvedValue('unknown')
    render(<TicketLookup eventId="9" onLetIn={onLetIn} />)
    search('fan')
    fireEvent.click(await screen.findByRole('button', { name: 'Let in Fan 1, GA' }))
    expect(onLetIn).toHaveBeenCalledWith('1')
    expect(await screen.findByRole('button', { name: 'Let in Fan 1, GA' })).toBeTruthy()
  })

  it.each([
    ['nothing matches', () => answer(200, { tickets: [], more: false }), 'No tickets found'],
    ['there are too many', () => answer(200, { tickets: [ticket('1', 'valid')], more: true }), 'Type more'],
    ['the search is too short', () => answer(400, { error: 'Type at least 2 letters.' }), 'Type at least 2 letters.'],
    ['the login ran out', () => answer(401, {}), 'log in again'],
    ['there is no signal', () => vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline'))), 'No connection'],
  ])('explains when %s', async (_, setUp, message) => {
    setUp()
    render(<TicketLookup eventId="9" onLetIn={vi.fn()} />)
    search('fan')
    expect(await screen.findByText(new RegExp(message))).toBeTruthy()
  })
})
