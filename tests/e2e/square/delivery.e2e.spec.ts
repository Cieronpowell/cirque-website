import { expect, test } from '@playwright/test'

import { login } from '../../helpers/login'
import { findOrder } from '../../helpers/orders'
import { cleanupMerch, MERCH_FAN, MERCH_TEE, seedMerch } from '../../helpers/seedMerch'
import { setDelivery } from '../../helpers/seedPrices'
import { cleanupTestUser, seedTestUser, testUser } from '../../helpers/seedUser'
import { cards, emailsTo, payWith, squareHistory, visitor } from '../../helpers/standIn/browser'

test.describe('Merch for delivery', () => {
  test.beforeAll(async () => {
    await seedMerch()
    await setDelivery(true, 8.5)
    await seedTestUser()
  })
  test.afterAll(async () => {
    await setDelivery(true, 0)
    await cleanupMerch()
    await cleanupTestUser()
  })

  test('is charged for, goes to a Whistler address, and is marked delivered by the team', async ({ page }) => {
    await visitor(page)
    await page.goto('/merch')
    const card = page.getByTestId('merch-item').filter({ hasText: MERCH_TEE })
    await card.getByLabel(`Size of ${MERCH_TEE}`).selectOption('M')
    await card.getByRole('button', { name: /Add to cart/ }).click()
    await page.getByRole('link', { name: 'View cart' }).click()

    const form = page.getByRole('form', { name: 'Your cart' })
    await expect(form.getByTestId('total')).toHaveText('$40.00')
    await form.getByRole('radio', { name: 'Delivery in Whistler, $8.50' }).check()
    await expect(form.getByTestId('total')).toHaveText('$48.50')
    await form.getByLabel('Name').fill('E2E Merch Fan')
    await form.getByLabel(/^Email/).fill(MERCH_FAN)
    await form.getByLabel('Street address').fill('4545 Blackcomb Way')
    await form.getByLabel('Unit (optional)').fill('Unit 12')
    await form.getByLabel('Postal code').fill('V6B 1A1')
    await form.getByRole('checkbox').check()
    const next = form.getByRole('button', { name: /Continue to payment/ })
    await next.click()
    await expect(form.getByRole('status')).toHaveText('Sorry, we only deliver in Whistler.')
    await form.getByLabel('Postal code').fill('v8e0x9')
    await next.click()

    const pay = page.getByRole('region', { name: 'Pay for merch' })
    await expect(pay.getByTestId('pay-total')).toHaveText('$48.50')
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/merch\/order\//)
    const address = 'Unit 12, 4545 Blackcomb Way, Whistler, BC V8E 0X9'
    const summary = page.getByTestId('merch-order')
    await expect(summary).toContainText("We'll deliver it to")
    await expect(summary).toContainText(address)
    await expect(summary).toContainText('Total paid: $48.50')
    const orderPage = page.url()
    const orderNumber = (await page.getByTestId('order-number').textContent())!

    const { orders, payments } = await squareHistory(orderNumber)
    expect(orders[0].line_items.map((l) => [l.name, l.base_price_money.amount])).toEqual([[`${MERCH_TEE} (M)`, 4000], ['Delivery', 850]])
    expect(payments.map((p) => p.amount_money.amount)).toEqual([4850])
    await expect.poll(async () => (await emailsTo(MERCH_FAN)).filter((e) => e.subject.includes(orderNumber))).toHaveLength(1)
    const mail = (await emailsTo(MERCH_FAN)).find((e) => e.subject.includes(orderNumber))!
    expect(mail.text).toContain(address)
    expect(mail.text).toContain('Delivery: $8.50')
    expect(mail.text).toContain(orderPage)

    await login({ page, user: testUser })
    await page.goto(`/admin/collections/merch-orders/${(await findOrder('merch-orders', orderNumber)).id}`)
    await page.getByRole('button', { name: /^Mark as/ }).click()
    await expect(page.getByRole('button', { name: /^Undo/ })).toBeVisible()
    await page.goto(orderPage)
    await expect(summary).toContainText('Delivered.')
  })
})
