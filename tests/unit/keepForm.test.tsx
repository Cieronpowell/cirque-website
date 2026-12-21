import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NewsletterForm } from '@/components/NewsletterForm'
import { CardPayment } from '@/components/tickets/CardPayment'
import { TicketPicker } from '@/components/tickets/TicketPicker'
import { subscribeAction } from '@/lib/actions'
import { buyTicketsAction, payTicketsAction } from '@/lib/ticketing/actions'

vi.mock('@/lib/ticketing/actions', () => ({ buyTicketsAction: vi.fn(), cancelCheckoutAction: vi.fn(), payTicketsAction: vi.fn() }))
vi.mock('@/lib/actions', () => ({ subscribeAction: vi.fn() }))

beforeEach(() => vi.clearAllMocks())

const picker = (
  <TicketPicker
    eventId="9"
    tiers={[{ id: '2', name: 'Tier 1', price: 3000, remaining: 3, state: 'on-sale' }]}
    cardForm={{ kind: 'fake' }}
    bookingFeePerTicket={0}
    gstEnabled={false}
    gstRate={5}
    maxPerOrder={10}
    refundPolicy="All sales are final."
  />
)

const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = (name: string) => act(async () => void fireEvent.submit(screen.getByRole('form', { name })))

describe('forms after an error', () => {
  it('keeps the whole ticket order so the fan can fix one thing and carry on', async () => {
    vi.mocked(buyTicketsAction).mockResolvedValue({ status: 'error', message: "That promo code doesn't exist.", field: 'promoCode' })
    render(picker)
    type('How many Tier 1 tickets', '2')
    type('Name', 'Sam')
    type(/^Email/, 'sam@example.com')
    type(/Promo code/, 'NOPE')
    fireEvent.click(screen.getByRole('checkbox'))
    await submit('Buy tickets')

    const promo = screen.getByLabelText(/Promo code/) as HTMLInputElement
    expect(promo.value).toBe('NOPE')
    // The message is tied to the field it's about.
    expect(promo.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(promo.getAttribute('aria-describedby')!)?.textContent).toContain("doesn't exist")
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true)

    type(/Promo code/, '')
    await submit('Buy tickets')
    const sent = vi.mocked(buyTicketsAction).mock.calls[1][1]
    expect(Object.fromEntries(sent)).toMatchObject({ 'qty-2': '2', name: 'Sam', promoCode: '', acceptPolicy: 'on' })
  })

  it('keeps the newsletter fields after an error and clears them after a signup', async () => {
    vi.mocked(subscribeAction).mockResolvedValueOnce({ status: 'error', message: 'Please enter a valid email address.' })
    render(<NewsletterForm withName />)
    type('Your name', 'Sam')
    type('Your email', 'sam@bad')
    await submit('Newsletter signup')
    const email = screen.getByLabelText('Your email') as HTMLInputElement
    expect(email.value).toBe('sam@bad')
    expect(email.autocomplete).toBe('email')
    expect(document.getElementById(email.getAttribute('aria-describedby')!)?.textContent).toContain('valid email')

    vi.mocked(subscribeAction).mockResolvedValueOnce({ status: 'success', message: "You're on the list." })
    await submit('Newsletter signup')
    expect(email.value).toBe('')
  })
})

describe('the payment step', () => {
  const step = (
    <CardPayment
      config={{ kind: 'fake' }}
      token="t"
      orderNumber="C1"
      total={3000}
      expiresAt={new Date(Date.now() + 600_000).toISOString()}
      buyer={{ name: 'Sam', email: 'sam@example.com' }}
      onStartAgain={vi.fn()}
      onChangeTickets={vi.fn()}
    />
  )
  it('takes keyboard focus when it appears', () => {
    render(step)
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Payment' }))
  })
  it("doesn't claim the card wasn't charged when the connection drops", async () => {
    vi.mocked(payTicketsAction).mockRejectedValue(new Error('offline'))
    render(step)
    type(/Card number/, '4111 1111 1111 1111')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Pay $30.00' })))
    expect(screen.getByRole('status').textContent).toMatch(/can't tell if the payment went through/)
    expect(screen.getByRole('status').textContent).not.toMatch(/not charged/)
  })
})
