import { expect, test } from '@playwright/test'

import { holdTickets, pickTickets } from '../../helpers/journeys'
import { findOrder } from '../../helpers/orders'
import { cleanupPrices, GST_NUMBER, PROMO_FREE, PROMO_ONCE, seedPrices } from '../../helpers/seedPrices'
import { changeTier, cleanupTickets, seedTicketedEvent } from '../../helpers/seedTickets'
import { cards, emailsTo, payWith, squareHistory, visitor } from '../../helpers/standIn/browser'

test.describe.serial('Promo codes and GST', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
    await changeTier('Early bird', { price: 19.95 })
    await seedPrices()
  })
  test.afterAll(async () => {
    await cleanupTickets()
    await cleanupPrices()
  })
  test.beforeEach(({ page }) => visitor(page))

  test('GST is charged on tickets and the booking fee', async ({ page }) => {
    const email = `e2e-gst-${Date.now()}@example.com`
    const { form, submit, pay } = await pickTickets(page, { quantity: 2, email })
    // 2 × $19.95 + 2 × $1 = $41.90, and 5% of that is $2.095.
    await expect(form.getByTestId('total')).toHaveText('$44.00')
    await expect(form.getByText('$2.10')).toBeVisible()
    await submit.click()
    await expect(pay.getByTestId('pay-total')).toHaveText('$44.00')
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByText('Total paid: $44.00')).toBeVisible()
    await expect.poll(() => emailsTo(email)).toHaveLength(1)
    expect((await emailsTo(email))[0].html).toContain(`Total paid: $44.00 (GST no. ${GST_NUMBER})`)
  })

  test('a promo code comes off before GST, and Square charges the same total', async ({ page }) => {
    const { pay, orderNumber } = await holdTickets(page, { quantity: 1, email: 'e2e-promo@example.com', promoCode: PROMO_ONCE.toLowerCase() })
    // $19.95 less 20% is $15.96. With the $1 fee and 5% GST, $17.81.
    await expect(pay.getByTestId('pay-total')).toHaveText('$17.81')
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByText('Total paid: $17.81')).toBeVisible()
    expect((await squareHistory(orderNumber)).payments.map((p) => p.amount_money.amount)).toEqual([1781])
    expect(await findOrder('orders', orderNumber)).toMatchObject({ subtotal: 19.95, discount: 3.99, bookingFee: 1, gst: 0.85, total: 17.81 })
  })

  test('a code that works once is refused the second time', async ({ page }) => {
    const { form, submit } = await pickTickets(page, { quantity: 1, email: 'e2e-promo-2@example.com', promoCode: PROMO_ONCE })
    await submit.click()
    await expect(form.getByRole('status')).toHaveText('That code has been fully used.')
  })

  test('a 100% off code gives free tickets with no card, fee or GST', async ({ page }) => {
    const email = `e2e-free-${Date.now()}@example.com`
    const { submit } = await pickTickets(page, { quantity: 2, email, promoCode: PROMO_FREE })
    await submit.click()
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByRole('heading', { level: 1 })).toContainText("You're in")
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    await expect(page.getByText('Total paid: $0.00')).toBeVisible()
    const orderNumber = (await page.getByText(/^Order CQ/).locator('strong').textContent())!
    expect((await squareHistory(orderNumber)).orders).toEqual([])
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'comp', total: 0, bookingFee: 0, gst: 0 })
    await expect.poll(() => emailsTo(email)).toHaveLength(1)
  })
})
