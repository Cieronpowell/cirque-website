import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CardPayment } from '@/components/tickets/CardPayment'
import { payTicketsAction } from '@/lib/ticketing/actions'

vi.mock('@/lib/ticketing/actions', () => ({ payTicketsAction: vi.fn() }))

const props = {
  config: { kind: 'fake' } as const,
  token: 'T'.repeat(32),
  orderNumber: 'CQ-ABC234',
  total: 5200,
  expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
  buyer: { name: 'Ada Lovelace', email: 'ada@example.com' },
  onStartAgain: vi.fn(),
  onChangeTickets: vi.fn(),
}

const payButton = () => screen.getByRole('button', { name: /pay \$52\.00/i }) as HTMLButtonElement
const cardField = () => screen.getByLabelText(/card number/i)

describe('CardPayment (test mode)', () => {
  beforeEach(() => vi.mocked(payTicketsAction).mockReset())

  it('shows the order total and waits for a card', () => {
    render(<CardPayment {...props} />)
    expect(screen.getByTestId('pay-total').textContent).toBe('$52.00')
    expect(payButton().disabled).toBe(true)
    fireEvent.change(cardField(), { target: { value: '4111 1111 1111 1111' } })
    expect(payButton().disabled).toBe(false)
  })

  it('pays with the test card and goes to the order page', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    vi.mocked(payTicketsAction).mockResolvedValue({ status: 'paid', redirectUrl: '/tickets/order/X' })
    render(<CardPayment {...props} />)
    fireEvent.change(cardField(), { target: { value: '4111 1111 1111 1111' } })
    await act(async () => fireEvent.click(payButton()))
    expect(payTicketsAction).toHaveBeenCalledWith(props.token, 'fake-ok')
    expect(assign).toHaveBeenCalledWith('/tickets/order/X')
    vi.unstubAllGlobals()
  })

  it('shows a decline and lets the fan try again', async () => {
    vi.mocked(payTicketsAction).mockResolvedValue({ status: 'error', message: 'Your card was declined. Please try another card.' })
    render(<CardPayment {...props} />)
    fireEvent.change(cardField(), { target: { value: '4000 0000 0000 0002' } })
    await act(async () => fireEvent.click(payButton()))
    expect(payTicketsAction).toHaveBeenCalledWith(props.token, 'fake-decline')
    expect(screen.getByRole('status').textContent).toBe('Your card was declined. Please try another card.')
    expect(payButton().disabled).toBe(false)
  })

  it('sends the fan back to pick tickets when the hold is gone', async () => {
    vi.mocked(payTicketsAction).mockResolvedValue({ status: 'error', message: 'Held too long', startAgain: true })
    render(<CardPayment {...props} />)
    fireEvent.change(cardField(), { target: { value: '4111111111111111' } })
    await act(async () => fireEvent.click(payButton()))
    expect(props.onStartAgain).toHaveBeenCalledWith('Held too long')
  })

  it('lets the fan go back and change tickets', () => {
    render(<CardPayment {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change tickets' }))
    expect(props.onChangeTickets).toHaveBeenCalled()
  })
})

describe("CardPayment with Square's own card form", () => {
  const square = { ...props, config: { kind: 'square', environment: 'sandbox', applicationId: 'sandbox-app', locationId: 'LOC1' } as const }
  const card = { attach: vi.fn(async () => undefined), destroy: vi.fn(async () => true), tokenize: vi.fn() }
  const payments = vi.fn(() => ({ card: async () => card }))

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(payTicketsAction).mockReset()
    vi.stubGlobal('Square', { payments })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('puts the form on the page with our Square keys, and sends us only the token', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    card.tokenize.mockResolvedValue({ status: 'OK', token: 'cnon:from-square' })
    vi.mocked(payTicketsAction).mockResolvedValue({ status: 'paid', redirectUrl: '/tickets/order/X' })
    await act(async () => void render(<CardPayment {...square} />))
    expect(payments).toHaveBeenCalledWith('sandbox-app', 'LOC1')
    expect(card.attach).toHaveBeenCalledWith('#square-card')

    await act(async () => fireEvent.click(payButton()))
    expect(card.tokenize).toHaveBeenCalledWith({
      amount: '52.00',
      currencyCode: 'CAD',
      intent: 'CHARGE',
      customerInitiated: true,
      sellerKeyedIn: false,
      billingContact: { givenName: 'Ada', familyName: 'Lovelace', email: 'ada@example.com' },
    })
    expect(payTicketsAction).toHaveBeenCalledWith(props.token, 'cnon:from-square')
    expect(assign).toHaveBeenCalledWith('/tickets/order/X')
  })

  it('charges nothing when Square says the card details are wrong', async () => {
    card.tokenize.mockResolvedValue({ status: 'ERROR', errors: [{ message: 'Card number is not valid' }] })
    await act(async () => void render(<CardPayment {...square} />))
    await act(async () => fireEvent.click(payButton()))
    expect(screen.getByRole('status').textContent).toBe('Card number is not valid')
    expect(payTicketsAction).not.toHaveBeenCalled()
    expect(payButton().disabled).toBe(false)
  })

  it("says so when Square's form can't load, and Pay stays off", async () => {
    card.attach.mockRejectedValueOnce(new Error('blocked'))
    await act(async () => void render(<CardPayment {...square} />))
    expect(screen.getByRole('status').textContent).toContain("The card form didn't load")
    expect(payButton().disabled).toBe(true)
  })
})
