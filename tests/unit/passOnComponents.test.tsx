import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { EventBuyBar } from '@/components/EventBuyBar'
import { ChangePlace } from '@/components/passOn/ChangePlace'
import { JoinWaitlist } from '@/components/passOn/JoinWaitlist'
import { OfferedTicket } from '@/components/passOn/OfferedTicket'
import { PassOnTicket } from '@/components/passOn/PassOnTicket'

const actions = vi.hoisted(() => ({
  joinWaitlistAction: vi.fn(),
  buyOfferedAction: vi.fn(),
  changePlaceAction: vi.fn(),
  putUpTicketAction: vi.fn(),
  takeBackTicketAction: vi.fn(),
}))
const refresh = vi.hoisted(() => vi.fn())
vi.mock('@/lib/passOn/actions', () => actions)
vi.mock('@/lib/ticketing/actions', () => ({ cancelCheckoutAction: vi.fn(async () => undefined), payTicketsAction: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

beforeEach(() => {
  vi.clearAllMocks()
  for (const a of [actions.changePlaceAction, actions.putUpTicketAction, actions.takeBackTicketAction]) a.mockResolvedValue({ ok: true })
})

describe('PassOnTicket', () => {
  const props = { orderToken: 'TOKEN', ticketId: '7', label: 'ticket 2', payback: 2886, fee: 114 }

  it('says what comes back and what is kept before putting a ticket up', async () => {
    render(<PassOnTicket {...props} state="can" />)
    fireEvent.click(screen.getByRole('button', { name: "Can't make it? Pass it on (ticket 2)" }))
    expect(actions.putUpTicketAction).not.toHaveBeenCalled()
    const panel = screen.getByRole('group', { name: 'Pass on ticket 2' })
    expect(panel.textContent).toContain('$28.86 goes back to your card')
    expect(panel.textContent).toContain('$1.14 is kept for the card fee')
    expect(document.activeElement).toBe(panel)
    fireEvent.click(screen.getByRole('button', { name: 'Pass it on' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(actions.putUpTicketAction).toHaveBeenCalledWith('TOKEN', '7')
  })

  it('leaves out the card fee when there is none, and backs out', () => {
    render(<PassOnTicket {...props} fee={0} state="can" />)
    fireEvent.click(screen.getByRole('button', { name: /Pass it on \(ticket 2\)/ }))
    expect(screen.getByRole('group').textContent).not.toContain('card fee')
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.queryByRole('group')).toBeNull()
    expect(actions.putUpTicketAction).not.toHaveBeenCalled()
  })

  it('takes a ticket back, and says why when it is too late', async () => {
    actions.takeBackTicketAction.mockResolvedValue({ ok: false, error: 'Someone has already bought this ticket.' })
    render(<PassOnTicket {...props} state="up" />)
    fireEvent.click(screen.getByRole('button', { name: 'Take it back (ticket 2)' }))
    expect(await screen.findByText('Someone has already bought this ticket.')).toBeTruthy()
  })

  it('offers no way back while someone is paying', () => {
    render(<PassOnTicket {...props} state="buying" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('JoinWaitlist', () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Join the waitlist' }))
  }

  it('confirms, and moves the focus there', async () => {
    actions.joinWaitlistAction.mockResolvedValue({ status: 'joined' })
    render(<JoinWaitlist eventId="4" />)
    fill()
    const done = await screen.findByRole('heading', { name: 'Check your email' })
    // Focus moves in an effect, which can run just after the heading appears.
    await waitFor(() => expect(document.activeElement).toBe(done))
    const sent = actions.joinWaitlistAction.mock.calls[0][1] as FormData
    expect(Object.fromEntries(sent)).toMatchObject({ eventId: '4', name: 'Ada', email: 'ada@example.com' })
  })

  it('ties an error to its field and keeps what was typed', async () => {
    actions.joinWaitlistAction.mockResolvedValue({ status: 'error', message: 'Please enter a valid email address.', field: 'email' })
    render(<JoinWaitlist eventId="4" />)
    fill()
    expect(await screen.findByText('Please enter a valid email address.')).toBeTruthy()
    expect(screen.getByLabelText('Email').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Ada')
  })
})

describe('OfferedTicket', () => {
  const props = {
    token: 'PLACE',
    title: 'Night Circus',
    tier: 'Tier 1',
    until: 'Friday at 9 p.m.',
    price: 3000,
    bookingFee: 100,
    gst: 0,
    total: 3100,
    buyer: { name: 'Ada', email: 'ada@example.com' },
    refundPolicy: 'All sales are final.',
    termsLink: false,
  }

  it('shows the price and deadline, then the card form', async () => {
    actions.buyOfferedAction.mockResolvedValue({ status: 'pay', token: 'ORDER', orderNumber: 'CQ-1', total: 3100, expiresAt: new Date(Date.now() + 600_000).toISOString() })
    render(<OfferedTicket {...props} cardForm={{ kind: 'fake' }} />)
    expect(screen.getByText('Friday at 9 p.m.')).toBeTruthy()
    expect(screen.getByTestId('total').textContent).toBe('$31.00')
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }))
    expect((await screen.findByRole('region', { name: 'Pay for your ticket' })).textContent).toContain('CQ-1')
    expect((actions.buyOfferedAction.mock.calls[0][1] as FormData).get('token')).toBe('PLACE')
  })

  it('has nothing to press while online sales are off', () => {
    render(<OfferedTicket {...props} cardForm={null} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('ChangePlace', () => {
  it.each([
    ['leave', 'Leave the waitlist', 'leave'],
    ['confirm', 'Confirm my place', 'join'],
    ['rejoin', 'Get back in line', 'join'],
  ] as const)('can %s', async (to, name, sent) => {
    render(<ChangePlace token="PLACE" to={to} />)
    fireEvent.click(screen.getByRole('button', { name }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(actions.changePlaceAction).toHaveBeenCalledWith('PLACE', sent)
  })
})

describe('the phone buy bar on a sold-out night', () => {
  it('links to the waitlist only when there is one', () => {
    const { rerender } = render(<EventBuyBar tier="sold-out" />)
    expect(screen.queryByRole('link')).toBeNull()
    rerender(<EventBuyBar tier="sold-out" waitlist />)
    expect(screen.getByRole('link', { name: 'Join the waitlist' }).getAttribute('href')).toBe('#waitlist')
  })
})
