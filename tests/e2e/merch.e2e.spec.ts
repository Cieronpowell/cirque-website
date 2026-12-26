import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { login } from '../helpers/login'
import { cleanupMerch, MERCH_EVENT, MERCH_FAN, MERCH_TEE, seedMerch } from '../helpers/seedMerch'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

// Runs with SQUARE_ENVIRONMENT=fake, so the card form is a plain test field.
test.describe.serial('Buying merch', () => {
  let orderNumber = ''

  test.beforeAll(async () => {
    await seedMerch()
    await seedTestUser()
  })
  test.afterAll(async () => {
    await cleanupMerch()
    await cleanupTestUser()
  })

  const card = (page: Page) => page.getByTestId('merch-item').filter({ hasText: MERCH_TEE })

  test('a fan on a phone adds a tee, pays on the site and gets an order number', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/merch')
    await expect(page.getByTestId('cart-bar')).toHaveCount(0)
    await expect(card(page).locator('option', { hasText: 'L (sold out)' })).toHaveAttribute('disabled', '')
    await card(page).getByLabel(`Size of ${MERCH_TEE}`).selectOption('M')
    await card(page).getByRole('button', { name: /Add to cart/ }).click()
    await expect(page.getByTestId('cart-bar')).toContainText('1 item · $40.00')
    await expectAccessible(page, 'merch page with a cart')
    await page.getByRole('link', { name: 'View cart' }).click()

    const form = page.getByRole('form', { name: 'Your cart' })
    await form.getByLabel(/How many/).selectOption('2')
    await expect(form.getByTestId('total')).toHaveText('$80.00')
    // The cart is still there after a refresh.
    await page.reload()
    await expect(form.getByTestId('total')).toHaveText('$80.00')
    // Local delivery is on and free unless the team changes it.
    await form.getByRole('radio', { name: 'Delivery in Whistler, free' }).check()
    await expect(form.getByLabel('Street address')).toBeVisible()
    await expect(form.getByTestId('total')).toHaveText('$80.00')
    await form.getByRole('radio', { name: /Pick up at an event/ }).check()
    await form.getByRole('combobox', { name: /^Pick up at/ }).selectOption({ label: (await form.locator('option', { hasText: MERCH_EVENT }).textContent())! })
    await form.getByLabel('Name').fill('E2E Merch Fan')
    await form.getByLabel(/^Email/).fill(MERCH_FAN)
    await form.getByRole('checkbox').check()
    await expectAccessible(page, 'cart')
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.setViewportSize({ width: 390, height: 844 })
    await form.getByRole('button', { name: /Continue to payment/ }).click()

    const pay = page.getByRole('region', { name: 'Pay for merch' })
    await expect(pay.getByTestId('pay-total')).toHaveText('$80.00')
    await pay.getByLabel(/card number/i).fill('4000 0000 0000 0002')
    await pay.getByRole('button', { name: 'Pay $80.00' }).click()
    await expect(pay.getByRole('status')).toHaveText('Your card was declined. Please try another card.')
    await pay.getByLabel(/card number/i).fill('4111 1111 1111 1111')
    await pay.getByRole('button', { name: 'Pay $80.00' }).click()

    await page.waitForURL(/\/merch\/order\//)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Order confirmed')
    await expect(page.getByTestId('merch-order')).toContainText(`2 × ${MERCH_TEE} (M)`)
    await expect(page.getByTestId('merch-order')).toContainText(MERCH_EVENT)
    await expect(page.getByTestId('merch-order').getByTestId('check-junk')).toBeVisible()
    orderNumber = (await page.getByTestId('order-number').textContent())!
    expect(orderNumber).toMatch(/^CM-/)
    await expectAccessible(page, 'merch order')
    expect((await page.request.get(page.url())).headers()['referrer-policy']).toBe('same-origin')
  })

  test('that was the last one, so the tee is sold out and the cart is empty', async ({ page }) => {
    await page.goto('/merch')
    await expect(card(page).getByText('Sold out', { exact: true })).toBeVisible()
    await expect(card(page).getByRole('button')).toHaveCount(0)
    await page.goto('/merch/cart')
    await expect(page.getByText('Your cart is empty.')).toBeVisible()
  })

  test('the team hands it over, then a refund puts it back on sale', async ({ page }) => {
    await login({ page, user: testUser })
    await page.goto('/admin/collections/merch-orders')
    const row = page.getByRole('row').filter({ hasText: orderNumber })
    await expect(row).toContainText('To hand over')
    await row.getByRole('link', { name: orderNumber }).click()
    // L has none left, so a swap is refused.
    await page.getByRole('button', { name: 'Swap a size' }).click()
    await page.getByLabel('New size').selectOption('L')
    await page.getByRole('button', { name: 'Confirm swap' }).click()
    await expect(page.getByText(`Not enough ${MERCH_TEE} left in L.`)).toBeVisible()
    await page.getByRole('button', { name: 'Mark as handed over' }).click()
    await expect(page.getByRole('button', { name: 'Undo handed over' })).toBeVisible()

    await page.goto('/admin/accounting')
    await expect(page.getByRole('row', { name: /Merch \(online\)/ })).toContainText('$80.00')

    await page.goBack()
    await page.getByRole('button', { name: 'Refund order' }).click()
    await page.getByLabel('Refund reason').fill('Faulty')
    // The page reloads to show the refund.
    const reloaded = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Confirm full refund' }).click()
    await reloaded
    await expect(page.getByRole('button', { name: 'Refund order' })).toHaveCount(0)
    await page.goto('/merch')
    await expect(card(page).getByRole('button', { name: /Add to cart/ })).toBeVisible()
  })

  test('orders are private', async ({ request }) => {
    expect((await request.get('/api/merch-orders')).status()).toBe(403)
    expect((await request.post('/api/merch-orders-admin/1/refund')).status()).toBe(401)
    expect((await request.get(`/merch/order/${'Z'.repeat(32)}`)).status()).toBe(404)
  })

  test('with the feature off, merch is shown but cannot be bought', async ({ page }) => {
    await switchFeatures([])
    await page.goto('/merch')
    await expect(card(page)).toBeVisible()
    await expect(card(page).getByRole('button')).toHaveCount(0)
    expect((await page.goto('/merch/cart'))!.status()).toBe(404)
    await login({ page, user: testUser })
    await expect(page.locator('a[href="/admin/collections/merch"]').first()).toBeAttached()
    await expect(page.locator('a[href="/admin/collections/merch-orders"]')).toHaveCount(0)
  })
})
