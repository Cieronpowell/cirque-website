import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import MerchOrderPage from '@/app/(frontend)/merch/order/[token]/page'
import TicketOrderPage from '@/app/(frontend)/tickets/order/[token]/page'

const order = vi.hoisted(() => ({ status: 'paid' }))
const saved = () => ({
  id: 1,
  status: order.status,
  orderNumber: 'C-1',
  buyerEmail: 'fan@example.com',
  total: 20,
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
  event: { title: 'Night Circus', slug: 'night-circus', date: '2027-01-02T04:00:00.000Z' },
})

vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ notFound: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('@/components/PageHero', () => ({ PageHero: () => null }))
vi.mock('@/lib/data', () => ({ getClient: async () => ({}) }))
vi.mock('@/lib/featureFlags', () => ({ isFeatureOn: async () => false }))
const passOn = vi.hoisted(() => ({ passOnByTicket: vi.fn(async () => ({})), passedOnTickets: vi.fn(async () => [] as Array<{ payback: number; sent: boolean }>) }))
vi.mock('@/lib/passOn/waitlist', () => passOn)
vi.mock('@/lib/passOn/actions', () => ({}))
vi.mock('@/lib/crews/actions', () => ({ crewAction: vi.fn() }))
vi.mock('@/lib/crews/service', () => ({ crewOfOrder: vi.fn() }))
vi.mock('@/lib/ticketing/deps', () => ({ ticketingDeps: () => ({}) }))
vi.mock('@/lib/ticketing/service', () => ({
  findOrderByToken: async () => saved(),
  getTicketingSettings: async () => ({}),
  orderTickets: async () => [],
  syncOrderWithSquare: vi.fn(),
}))
vi.mock('@/lib/merch/service', () => ({
  findMerchOrderByToken: async () => saved(),
  getMerchSettings: async () => ({}),
  pickupOf: () => null,
  syncMerchOrder: vi.fn(),
}))

afterEach(cleanup)

describe.each([
  ['ticket', TicketOrderPage],
  ['merch', MerchOrderPage],
])('the %s order page', (_, Page) => {
  const show = async (status: string) => {
    order.status = status
    render(await Page({ params: Promise.resolve({ token: 'abc' }) }))
  }

  it('tells someone who has paid to check their junk folder', async () => {
    await show('paid')
    expect(screen.getByText("Can't see the email? Check your junk or spam folder.")).toBeTruthy()
    expect(screen.getByText(/fan@example\.com/)).toBeTruthy()
  })

  it.each(['pending', 'expired', 'refunded'])('says nothing about junk when the order is %s', async (status) => {
    await show(status)
    expect(screen.queryByTestId('check-junk')).toBeNull()
  })
})

describe('an order whose tickets were passed on', () => {
  it.each([
    [true, '$28.86 went back to your card. It can take a few days to show.'],
    [false, '$28.86 is going back to your card.'],
  ])('says where the money is (sent: %s), with no codes to show', async (sent, text) => {
    order.status = 'paid'
    passOn.passedOnTickets.mockResolvedValueOnce([{ payback: 2886, sent }])
    render(await TicketOrderPage({ params: Promise.resolve({ token: 'abc' }) }))
    expect(screen.getByText('You passed on a ticket.')).toBeTruthy()
    expect(screen.getByText(text)).toBeTruthy()
    expect(screen.queryByText(/Show a code at the door/)).toBeNull()
  })
})
