import { expect, test, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'
import { cleanupTickets, seedTicketedEvent, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

// Runs with SQUARE_ENVIRONMENT=fake, so "Square" is a local test page.
test.describe.serial('Buying tickets and scanning them at the door', () => {
  let codes: string[] = []

  test.beforeAll(async () => {
    await seedTicketedEvent()
    await seedTestUser()
  })
  test.afterAll(async () => {
    await cleanupTickets()
    await cleanupTestUser()
  })

  test('a fan buys two tickets and gets QR codes', async ({ page }) => {
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await expect(form.getByTestId('tier')).toHaveCount(2)
    await expect(form.getByText('Opens when the tier above sells out')).toBeVisible()

    await form.getByLabel('How many Early bird tickets').selectOption('2')
    await expect(form.getByTestId('total')).toHaveText('$42.00')
    await form.getByLabel('Name').fill('E2E Fan')
    await form.getByLabel(/^Email/).fill('e2e-fan@example.com')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()

    await page.waitForURL(/\/tickets\/fake-pay\//)
    await expect(page.getByText('$42.00')).toBeVisible()
    await page.getByRole('button', { name: 'Pay (test)' }).click()

    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByRole('heading', { level: 1 })).toContainText("You're in")
    const tickets = page.getByTestId('ticket')
    await expect(tickets).toHaveCount(2)
    await expect(tickets.first().locator('svg')).toBeVisible()
    codes = await tickets.locator('.font-mono').allTextContents()
    expect(codes).toHaveLength(2)

    const png = await page.request.get(`/tickets/qr/${codes[0]}`)
    expect(png.headers()['content-type']).toBe('image/png')
  })

  test('a bad promo code is refused on the event page', async ({ page }) => {
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await form.getByLabel('How many Early bird tickets').selectOption('1')
    await form.getByLabel('Name').fill('E2E Fan')
    await form.getByLabel(/^Email/).fill('e2e-fan@example.com')
    await form.getByLabel(/promo code/i).fill('NOTACODE')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    await expect(form.getByRole('status')).toHaveText("That promo code doesn't exist.")
  })

  test('door staff scan a ticket once', async ({ browser }) => {
    const page: Page = await (await browser.newContext()).newPage()
    await login({ page, user: testUser })
    await page.goto('/admin/scan')
    await expect(page.getByRole('heading', { name: 'Door scanner' })).toBeVisible()
    const eventValue = await page.locator('option', { hasText: 'E2E Ticketed Night' }).getAttribute('value')
    await page.getByLabel('Event').selectOption(eventValue!)

    await page.getByLabel('Ticket code').fill(codes[0])
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'ok')
    await expect(page.getByTestId('scan-result')).toContainText('E2E Fan')

    await page.getByLabel('Ticket code').fill(codes[0])
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'already')

    await page.getByLabel('Ticket code').fill('ZZZZZZZZZZZZZZZZZZZZ')
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'invalid')
  })

  test('the accounts page shows the sale', async ({ browser }) => {
    const page: Page = await (await browser.newContext()).newPage()
    await login({ page, user: testUser })
    await page.goto('/admin/accounting')
    await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible()
    const row = page.getByRole('row', { name: /E2E Ticketed Night/ })
    await expect(row).toContainText('$42.00')
    const csv = await page.request.get('/api/accounting/export.csv')
    expect(csv.status()).toBe(200)
    expect(await csv.text()).toContain('E2E Ticketed Night')
  })

  test('orders, tickets and accounts are private', async ({ request }) => {
    for (const path of ['/api/orders', '/api/tickets', '/api/promo-codes', '/api/ledger-entries']) {
      expect((await request.get(path)).status(), path).toBe(403)
    }
    expect((await request.get('/api/accounting/export.csv')).status()).toBe(401)
    expect((await request.post('/api/door/check-in', { data: { code: codes[0] } })).status()).toBe(401)
  })
})
