import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { TicketPicker, type PickerTier } from '@/components/tickets/TicketPicker'

vi.mock('@/lib/ticketing/actions', () => ({ buyTicketsAction: vi.fn(), cancelCheckoutAction: vi.fn(), payTicketsAction: vi.fn() }))

const tiers: PickerTier[] = [
  { id: '1', name: 'Early bird', price: 2500, remaining: 0, state: 'sold-out' },
  { id: '2', name: 'Tier 1', price: 3000, remaining: 3, state: 'on-sale', description: 'Entry before 11pm' },
  { id: '3', name: 'Tier 2', price: 3500, remaining: 100, state: 'locked' },
]
const base = {
  eventId: '9',
  tiers,
  cardForm: { kind: 'fake' } as const,
  bookingFeePerTicket: 100,
  gstEnabled: false,
  gstRate: 5,
  maxPerOrder: 10,
  refundPolicy: 'All sales are final.',
}

describe('TicketPicker', () => {
  it('shows each tier, with a quantity only for the one on sale', () => {
    render(<TicketPicker {...base} />)
    expect(screen.getAllByTestId('tier')).toHaveLength(3)
    // Sold out: a red badge, no quantity. Not open yet: greyed out, with no text on screen.
    const [soldOut, onSale, later] = screen.getAllByTestId('tier')
    expect(soldOut.textContent).toContain('Sold out')
    expect(soldOut.querySelector('select')).toBeNull()
    expect(onSale.className).not.toContain('text-ink/75')
    // Greyed by colour, not opacity, so the text keeps enough contrast to read.
    expect(later.className).toContain('text-ink/75')
    expect(later.className).not.toContain('opacity')
    expect(later.querySelector('select')).toBeNull()
    // Screen readers still hear why it can't be picked.
    expect(later.textContent).toContain('Not on sale yet')
    expect(screen.queryByText(/opens when/i)).toBeNull()
    expect(screen.getAllByRole('combobox')).toHaveLength(1)
    // Never more than what's left.
    expect(screen.getByLabelText('How many Tier 1 tickets').querySelectorAll('option')).toHaveLength(4)
  })

  it('shows a per-person limit and stops the quantity there', () => {
    render(<TicketPicker {...base} tiers={[tiers[0], { ...tiers[1], maxPerBuyer: 1 }, tiers[2]]} />)
    expect(screen.getAllByText('Limit 1 per person')).toHaveLength(1)
    expect(screen.getByLabelText('How many Tier 1 tickets').querySelectorAll('option')).toHaveLength(2)
  })

  it('totals the order with the booking fee as quantities change', () => {
    render(<TicketPicker {...base} />)
    expect(screen.queryByTestId('total')).toBeNull()
    expect((screen.getByRole('button', { name: /continue to payment/i }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('How many Tier 1 tickets'), { target: { value: '2' } })
    expect(screen.getByTestId('total').textContent).toBe('$62.00')
    expect((screen.getByRole('button', { name: /continue to payment/i }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('links the terms next to the refund policy when that page is on', () => {
    const { rerender } = render(<TicketPicker {...base} />)
    expect(screen.queryByRole('link', { name: /terms/ })).toBeNull()
    expect(screen.getByRole('checkbox', { name: 'I agree: All sales are final.' })).toBeTruthy()
    rerender(<TicketPicker {...base} termsLink />)
    const link = screen.getByRole('link', { name: 'terms (opens in a new tab)' })
    expect(link.getAttribute('href')).toBe('/terms')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(screen.getByRole('checkbox', { name: /I agree to the terms.*All sales are final\./ })).toBeTruthy()
  })

  it('adds GST to the estimate when turned on', () => {
    render(<TicketPicker {...base} bookingFeePerTicket={0} gstEnabled />)
    fireEvent.change(screen.getByLabelText('How many Tier 1 tickets'), { target: { value: '1' } })
    expect(screen.getByTestId('total').textContent).toBe('$31.50')
  })

  it('shows the refund policy the buyer must accept', () => {
    render(<TicketPicker {...base} />)
    const box = screen.getByRole('checkbox') as HTMLInputElement
    expect(box.required).toBe(true)
    expect(screen.getByText('All sales are final.')).toBeTruthy()
  })

  it('says when online sales are closed', () => {
    render(<TicketPicker {...base} cardForm={null} />)
    expect(screen.getByText('Online sales open soon.')).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
  })
})
