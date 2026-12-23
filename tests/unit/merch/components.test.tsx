import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MerchOrderActions } from '@/components/admin/MerchOrderActions'
import { AddToCart } from '@/components/merch/AddToCart'
import { CartBar } from '@/components/merch/CartBar'
import { MerchCheckout } from '@/components/merch/MerchCheckout'
import { MerchItem } from '@/components/MerchItem'
import { buyMerchAction, cancelMerchCheckoutAction, payMerchAction } from '@/lib/merch/actions'
import { CART_KEY, type ShopProduct } from '@/lib/merch/cart'

vi.mock('next/image', () => ({ default: () => null }))
vi.mock('@/lib/merch/actions', () => ({ buyMerchAction: vi.fn(), payMerchAction: vi.fn(), cancelMerchCheckoutAction: vi.fn(async () => undefined) }))
vi.mock('@/lib/ticketing/actions', () => ({ payTicketsAction: vi.fn() }))
const doc = { status: 'paid', handover: 'waiting' }
vi.mock('@payloadcms/ui', () => ({
  useDocumentInfo: () => ({ id: 7 }),
  useFormFields: (pick: (s: unknown[]) => unknown) => pick([{ status: { value: doc.status }, handover: { value: doc.handover } }]),
}))

const tee: ShopProduct = { id: '1', name: 'Tee', price: 4000, sizes: [{ size: 'S', left: 0 }, { size: 'M', left: 2 }] }
const saved = () => JSON.parse(localStorage.getItem(CART_KEY) ?? '[]')
const fill = (quantity: number) => localStorage.setItem(CART_KEY, JSON.stringify([{ productId: '1', size: 'M', quantity }]))
const shop = {
  products: [tee],
  events: [{ id: '5', label: 'Night Circus, Friday' }],
  cardForm: { kind: 'fake' } as const,
  shipping: { enabled: false, price: 1500 },
  gstEnabled: false,
  gstRate: 5,
  policy: 'Final sale.',
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})
afterEach(cleanup)

describe('AddToCart', () => {
  it('needs a size, greys out sold-out ones and stops at what is left', () => {
    render(<><AddToCart product={tee} /><CartBar products={[tee]} /></>)
    const add = screen.getByRole('button', { name: /Add to cart/ })
    fireEvent.click(add)
    expect(screen.getByRole('status').textContent).toBe('Pick a size first.')
    expect((screen.getByRole('option', { name: 'S (sold out)' }) as HTMLOptionElement).disabled).toBe(true)
    expect(screen.queryByTestId('cart-bar')).toBeNull()

    fireEvent.change(screen.getByLabelText('Size of Tee'), { target: { value: 'M' } })
    fireEvent.click(add)
    fireEvent.click(add)
    expect(screen.getByTestId('cart-bar').textContent).toContain('2 items · $80.00')
    fireEvent.click(add)
    expect(screen.getByRole('status').textContent).toContain("That's all we can add")
    expect(saved()).toEqual([{ productId: '1', size: 'M', quantity: 2 }])
  })
})

describe('MerchItem in the shop', () => {
  const item = { id: 1, name: 'Tee', price: 40, available: true, sizes: ['S' as const], buyUrl: 'https://x.example', updatedAt: '', createdAt: '' }
  it('offers Add to cart instead of the outside link', () => {
    render(<MerchItem item={item} shop={tee} />)
    expect(screen.getByRole('button', { name: /Add to cart/ })).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })
  it('stamps Sold out when no size is left', () => {
    render(<MerchItem item={item} shop={{ ...tee, sizes: [{ size: 'M', left: 0 }] }} />)
    expect(screen.getByText('Sold out')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('MerchCheckout', () => {
  it('says when the cart is empty', () => {
    render(<MerchCheckout {...shop} />)
    expect(screen.getByText('Your cart is empty.')).toBeTruthy()
  })

  it('links the terms next to the returns policy when that page is on', () => {
    fill(1)
    render(<MerchCheckout {...shop} termsLink />)
    expect(screen.getByRole('link', { name: 'terms (opens in a new tab)' }).getAttribute('href')).toBe('/terms')
    expect(screen.getByRole('checkbox', { name: /I agree to the terms.*Final sale\./ })).toBeTruthy()
  })

  it('trims the cart to what is left, changes quantities and removes', () => {
    fill(5)
    render(<MerchCheckout {...shop} />)
    expect(screen.getByText(/we've updated it to what's left/)).toBeTruthy()
    expect(screen.getByTestId('total').textContent).toBe('$80.00')
    fireEvent.change(screen.getByLabelText('How many: Tee, M'), { target: { value: '1' } })
    expect(screen.getByTestId('total').textContent).toBe('$40.00')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Tee, M' }))
    expect(screen.getByText('Your cart is empty.')).toBeTruthy()
  })

  it('takes no orders with nowhere to collect, or with payments off', () => {
    fill(1)
    const { rerender } = render(<MerchCheckout {...shop} events={[]} />)
    expect(screen.getByText(/when our next event is announced/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Continue/ })).toBeNull()
    rerender(<MerchCheckout {...shop} cardForm={null} />)
    expect(screen.getByText('Online sales open soon.')).toBeTruthy()
  })

  it('asks for an address and adds delivery only when it is offered and picked', () => {
    fill(1)
    render(<MerchCheckout {...shop} shipping={{ enabled: true, price: 1500 }} />)
    expect(screen.queryByLabelText('Street address')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: /Delivery in Whistler/ }))
    expect(screen.getByLabelText('Street address')).toBeTruthy()
    expect(screen.queryByLabelText('Pick up at')).toBeNull()
    expect(screen.getByTestId('total').textContent).toBe('$55.00')
  })

  async function submit() {
    fireEvent.change(screen.getByLabelText('Pick up at'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'ada@example.com' } })
    fireEvent.click(screen.getByRole('checkbox'))
    await act(async () => fireEvent.submit(screen.getByRole('form', { name: 'Your cart' })))
  }

  it('ties a server error to its field and keeps the details', async () => {
    fill(1)
    vi.mocked(buyMerchAction).mockResolvedValue({ status: 'error', message: 'Bad email.', field: 'email' })
    render(<MerchCheckout {...shop} />)
    await submit()
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Bad email.'))
    expect(screen.getByLabelText(/^Email/).getAttribute('aria-invalid')).toBe('true')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Ada')
  })

  it('pays with the merch action, empties the cart and goes to the order', async () => {
    fill(1)
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    vi.mocked(buyMerchAction).mockResolvedValue({ status: 'pay', token: 'T', orderNumber: 'CM-1', total: 4000, expiresAt: new Date(Date.now() + 6e5).toISOString() })
    vi.mocked(payMerchAction).mockResolvedValue({ status: 'paid', redirectUrl: '/merch/order/T' })
    render(<MerchCheckout {...shop} />)
    await submit()
    const form = vi.mocked(buyMerchAction).mock.calls[0][1]
    expect(form.get('pickupEventId')).toBe('5')
    expect(JSON.parse(String(form.get('cart')))).toEqual([{ productId: '1', size: 'M', quantity: 1 }])
    const pay = within(await screen.findByRole('region', { name: 'Pay for merch' }))
    fireEvent.change(pay.getByLabelText(/card number/i), { target: { value: '4111 1111 1111 1111' } })
    await act(async () => fireEvent.click(pay.getByRole('button', { name: 'Pay $40.00' })))
    expect(payMerchAction).toHaveBeenCalledWith('T', 'fake-ok')
    expect(assign).toHaveBeenCalledWith('/merch/order/T')
    expect(saved()).toEqual([])
    vi.unstubAllGlobals()
  })

  it('gives the stock back when they change their order, and keeps the cart', async () => {
    fill(1)
    vi.mocked(buyMerchAction).mockResolvedValue({ status: 'pay', token: 'T', orderNumber: 'CM-1', total: 4000, expiresAt: new Date(Date.now() + 6e5).toISOString() })
    render(<MerchCheckout {...shop} />)
    await submit()
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Change your order' })))
    expect(cancelMerchCheckoutAction).toHaveBeenCalledWith('T')
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Ada')
    expect(saved()).toHaveLength(1)
  })
})

describe('MerchOrderActions', () => {
  afterEach(() => {
    doc.status = 'paid'
    vi.unstubAllGlobals()
  })
  it('only offers buttons on paid orders', () => {
    doc.status = 'refunded'
    const { container } = render(<MerchOrderActions />)
    expect(container.innerHTML).toBe('')
  })
  it('hands over, and asks for a reason before refunding', async () => {
    const fetch = vi.fn(async () => Response.json({ ok: false, error: 'Nope.' }))
    vi.stubGlobal('fetch', fetch)
    render(<MerchOrderActions />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark as handed over' })))
    expect(fetch).toHaveBeenCalledWith('/api/merch-orders-admin/7/handover', expect.objectContaining({ body: '{"done":true}' }))
    expect(screen.getByRole('status').textContent).toBe('Nope.')
    fireEvent.click(screen.getByRole('button', { name: 'Refund order' }))
    expect((screen.getByRole('button', { name: 'Confirm full refund' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
