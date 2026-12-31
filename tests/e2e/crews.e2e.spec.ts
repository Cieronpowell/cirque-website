import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { cleanupTickets, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

/** From the event page to the tickets page, paying with the test card form. */
async function buy(page: Page, { name, quantity = '1', crewName }: { name: string; quantity?: string; crewName?: string }) {
  const form = page.getByRole('form', { name: 'Buy tickets' })
  await form.getByLabel('How many Early bird tickets').selectOption(quantity)
  if (crewName) await form.getByLabel('What the crew should call you').fill(crewName)
  await form.getByLabel('Name', { exact: true }).fill(name)
  await form.getByLabel(/^Email/).fill(`e2e-crew-${name.toLowerCase()}@example.com`)
  await form.getByRole('checkbox').check()
  await form.getByRole('button', { name: /continue to payment/i }).click()
  const pay = page.getByRole('region', { name: 'Pay for tickets' })
  await pay.getByLabel(/card number/i).fill('4111 1111 1111 1111')
  await pay.getByRole('button', { name: /^Pay \$/ }).click()
  await page.waitForURL(/\/tickets\/order\//)
}

test.describe.serial('Crews', () => {
  let crewLink = ''
  let orderUrl = ''

  test.beforeAll(async () => {
    await seedTicketedEvent()
    await switchFeatures(['crews'])
  })
  // Each test is a different visitor, or they share the checkout's limit on tries.
  test.beforeEach(async ({ page }) => {
    const part = () => 1 + Math.floor(Math.random() * 250)
    await page.setExtraHTTPHeaders({ 'cf-connecting-ip': `10.${part()}.${part()}.${part()}` })
    await page.setViewportSize({ width: 390, height: 844 })
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
  })

  test('a fan starts a crew after buying, and makes a story picture', async ({ page }) => {
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    await buy(page, { name: 'Maya', quantity: '2' })
    orderUrl = page.url()
    const panel = page.getByTestId('crew-panel')
    await panel.getByLabel('Crew name').fill('E2E Chalet')
    await panel.getByRole('button', { name: 'Start a crew' }).click()
    await expect(panel.getByRole('heading', { name: 'E2E Chalet' })).toBeVisible()
    await expect(panel.getByText('2 in: Maya and 1 more')).toBeVisible()
    crewLink = (await panel.getByText(/\/crew\/[A-Z0-9]{10}$/).textContent())!

    await panel.getByRole('button', { name: 'Make a story picture' }).click()
    const picture = panel.getByRole('img', { name: /^Story picture: E2E Chalet/ })
    await expect(picture).toBeVisible()
    expect(await picture.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])).toEqual([1080, 1920])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await expectAccessible(page, 'crews')
  })

  test('a friend opens the link, buys, and joins the pyramid', async ({ page }) => {
    await page.goto(new URL(crewLink).pathname)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('E2E Chalet')
    await expect(page.getByTestId('pyramid')).toHaveAttribute('data-count', '2')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await expectAccessible(page, 'crews')
    await page.getByRole('link', { name: 'Get on the pyramid' }).click()
    await expect(page.getByTestId('joining-crew')).toContainText("You're joining E2E Chalet")
    await buy(page, { name: 'Jo', crewName: 'Jo' })
    await expect(page.getByTestId('crew-panel').getByText('3 in: Maya, Jo and 1 more')).toBeVisible()
  })

  test('switched off, there is no sign of it', async ({ page }) => {
    await switchFeatures([])
    expect((await page.goto(new URL(crewLink).pathname))!.status()).toBe(404)
    await page.goto(orderUrl)
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    await expect(page.getByTestId('crew-panel')).toHaveCount(0)
    await page.goto(`/events/${TICKET_EVENT_SLUG}?crew=${crewLink.slice(-10)}`)
    await expect(page.getByRole('form', { name: 'Buy tickets' })).toBeVisible()
    await expect(page.getByTestId('joining-crew')).toHaveCount(0)
  })
})
