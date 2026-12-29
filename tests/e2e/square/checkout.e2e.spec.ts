import { expect, test } from '@playwright/test'

import { holdTickets, refundInAdmin } from '../../helpers/journeys'
import { findOrder } from '../../helpers/orders'
import { cleanupMerch, MERCH_EVENT, MERCH_FAN, MERCH_TEE, seedMerch } from '../../helpers/seedMerch'
import { cleanupTickets, seedTicketedEvent } from '../../helpers/seedTickets'
import { cleanupTestUser, seedTestUser } from '../../helpers/seedUser'
import { cards, PAID, payWith, refundInSquare, REFUNDED, squareHistory, visitor, webhooksDelivered } from '../../helpers/standIn/browser'

test.beforeAll(() => seedTestUser())
test.afterAll(() => cleanupTestUser())
test.beforeEach(({ page }) => visitor(page))

test.describe.serial('Tickets, paid through Square', () => {
  test.beforeAll(seedTicketedEvent)
  test.afterAll(cleanupTickets)

  let first = ''

  test('a fan corrects their card, is declined, then pays, and Square confirms it', async ({ page }) => {
    const { pay, orderNumber } = await holdTickets(page, { quantity: 2, email: 'e2e-square-1@example.com' })
    first = orderNumber
    await expect(pay.getByTestId('pay-total')).toHaveText('$42.00')

    await payWith(pay, '1234')
    await expect(pay.getByRole('status')).toHaveText('Credit card number is not valid')
    await payWith(pay, cards.declined)
    await expect(pay.getByRole('status')).toHaveText('Your card was declined. Please try another card.')
    expect((await squareHistory(orderNumber)).payments).toEqual([])

    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByRole('heading', { level: 1 })).toContainText("You're in")
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    await expect(page.getByText('Total paid: $42.00')).toBeVisible()

    // One charge, for the right amount, for what was picked.
    await webhooksDelivered(orderNumber, PAID)
    const { orders, payments } = await squareHistory(orderNumber)
    expect(orders.map((o) => o.line_items.map((l) => [l.name, l.quantity, l.base_price_money.amount]))).toEqual([
      [['E2E Ticketed Night – Early bird', '2', 2000], ['Booking fee', '2', 100]],
    ])
    expect(payments.map((p) => p.amount_money.amount)).toEqual([4200])
    // Square's own fee only ever arrives in its message to the site.
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'paid', total: 42, processingFee: 1.52, square: { paymentId: payments[0].id } })
  })

  test('a refund in the admin gives the money back once', async ({ page }) => {
    const order = await findOrder('orders', first)
    await refundInAdmin(page, 'orders', order.id, 'Event cancelled')
    await webhooksDelivered(first, [...PAID, ...REFUNDED])
    expect((await squareHistory(first)).refunds).toMatchObject([{ amount_money: { amount: 4200 }, reason: 'Event cancelled' }])
    expect(await findOrder('orders', first)).toMatchObject({ status: 'refunded', refundedAmount: 42, refund: { status: 'COMPLETED' } })
  })

  test('if the connection drops while paying, the fan still gets tickets and is charged once', async ({ page }) => {
    const { pay, orderNumber } = await holdTickets(page, { quantity: 1, email: 'e2e-square-2@example.com' })
    await payWith(pay, cards.replyLost)
    await expect(pay.getByRole('status')).toHaveText('The payment did not go through. Please try again.')
    // Square did take the money, and tells the site so.
    await webhooksDelivered(orderNumber, PAID)
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByTestId('ticket')).toHaveCount(1)
    expect((await squareHistory(orderNumber)).payments).toHaveLength(1)
  })

  test("a refund made in Square's own dashboard reaches the site", async ({ page }) => {
    const { pay, orderNumber } = await holdTickets(page, { quantity: 2, email: 'e2e-square-3@example.com' })
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    await webhooksDelivered(orderNumber, PAID)
    const [payment] = (await squareHistory(orderNumber)).payments

    // Part of it back: they keep their tickets.
    await refundInSquare(payment.id, 1000)
    await webhooksDelivered(orderNumber, [...PAID, ...REFUNDED])
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'paid', refundedAmount: 10 })
    await page.reload()
    await expect(page.getByTestId('ticket')).toHaveCount(2)

    await refundInSquare(payment.id, 3200)
    await webhooksDelivered(orderNumber, [...PAID, ...REFUNDED, ...REFUNDED])
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'refunded', refundedAmount: 42 })
    await page.reload()
    await expect(page.getByText('This order was refunded. Its tickets no longer work.')).toBeVisible()
    await expect(page.getByTestId('ticket')).toHaveCount(0)
  })

  test('a payment message that is not from Square is refused', async ({ page, request }) => {
    const { orderNumber } = await holdTickets(page, { quantity: 1, email: 'e2e-square-4@example.com' })
    const [order] = (await squareHistory(orderNumber)).orders
    const payment = { id: 'forged', status: 'COMPLETED', order_id: order.id, amount_money: order.total_money }
    const res = await request.post('/api/square/webhook', {
      headers: { 'x-square-hmacsha256-signature': Buffer.from('forged').toString('base64') },
      data: { type: 'payment.updated', data: { object: { payment } } },
    })
    expect(res.status()).toBe(401)
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'pending' })
  })
})

test.describe.serial('Merch, paid through Square', () => {
  test.beforeAll(seedMerch)
  test.afterAll(cleanupMerch)

  test('a fan buys the last two tees, and a refund puts them back on sale', async ({ page }) => {
    const card = page.getByTestId('merch-item').filter({ hasText: MERCH_TEE })
    await page.goto('/merch')
    await card.getByLabel(`Size of ${MERCH_TEE}`).selectOption('M')
    await card.getByRole('button', { name: /Add to cart/ }).click()
    await page.getByRole('link', { name: 'View cart' }).click()
    const form = page.getByRole('form', { name: 'Your cart' })
    await form.getByLabel(/How many/).selectOption('2')
    await form.getByRole('combobox', { name: /^Pick up at/ }).selectOption({ label: (await form.locator('option', { hasText: MERCH_EVENT }).textContent())! })
    await form.getByLabel('Name').fill('E2E Merch Fan')
    await form.getByLabel(/^Email/).fill(MERCH_FAN)
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /Continue to payment/ }).click()

    const pay = page.getByRole('region', { name: 'Pay for merch' })
    await expect(pay.getByTestId('pay-total')).toHaveText('$80.00')
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/merch\/order\//)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Order confirmed')
    const orderNumber = (await page.getByTestId('order-number').textContent())!

    await webhooksDelivered(orderNumber, PAID)
    expect((await squareHistory(orderNumber)).payments.map((p) => p.amount_money.amount)).toEqual([8000])
    const order = await findOrder('merch-orders', orderNumber)
    expect(order).toMatchObject({ status: 'paid', total: 80, processingFee: 2.62 })
    await page.goto('/merch')
    await expect(card.getByText('Sold out', { exact: true })).toBeVisible()

    await refundInAdmin(page, 'merch-orders', order.id, 'Faulty')
    await webhooksDelivered(orderNumber, [...PAID, ...REFUNDED])
    expect((await squareHistory(orderNumber)).refunds.map((r) => r.amount_money.amount)).toEqual([8000])
    expect(await findOrder('merch-orders', orderNumber)).toMatchObject({ status: 'refunded', refundedAmount: 80 })
    await page.goto('/merch')
    await expect(card.getByRole('button', { name: /Add to cart/ })).toBeVisible()
  })
})
