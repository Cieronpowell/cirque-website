import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import { stampCardPath } from '../../src/lib/stamps/service'
import { newAccessToken, newOrderNumber, newTicketCode } from '../../src/lib/ticketing/codes'
import config from '../../src/payload.config.js'
import { expectAccessible } from '../helpers/axe'
import { findOrder } from '../helpers/orders'
import { cleanupTickets, doorUser, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

const PHONE = { width: 390, height: 844 }

const OTHER_NIGHT = 'e2e-other-stamped-night'

/** A second night this person came to, already scanned. */
async function attendAnotherNight(email: string) {
  const payload = await getPayload({ config })
  const event = await payload.create({
    collection: 'events',
    data: { title: 'E2E Other Night', slug: OTHER_NIGHT, date: new Date(Date.now() - 7 * 86_400_000).toISOString(), category: 'club-nights', _status: 'published' },
  })
  const tier = await payload.create({ collection: 'ticket-tiers', data: { event: event.id, name: 'GA', price: 20, capacity: 5 } })
  const order = await payload.create({
    collection: 'orders',
    data: { orderNumber: newOrderNumber(), accessToken: newAccessToken(), status: 'paid', event: event.id, buyerName: 'E2E Regular', buyerEmail: email },
  })
  await payload.create({
    collection: 'tickets',
    data: { code: newTicketCode(), event: event.id, tier: tier.id, order: order.id, status: 'checked-in', checkedInAt: new Date().toISOString() },
  })
}

test.describe('Hand stamps', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
    const payload = await getPayload({ config })
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { stampCard: { size: 2, reward: 'free coat check', promoPercent: 50, promoTickets: 1 } } })
    await switchFeatures([])
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
    const payload = await getPayload({ config })
    const where = { 'event.slug': { equals: OTHER_NIGHT } }
    for (const collection of ['tickets', 'orders', 'ticket-tiers'] as const) await payload.delete({ collection, where })
    await payload.delete({ collection: 'events', where: { slug: { equals: OTHER_NIGHT } } })
    await payload.delete({ collection: 'promo-codes', where: { notes: { contains: 'e2e-regular@example.com' } } })
  })

  test('a scan at the door stamps the card, and nothing shows while the feature is off', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await form.getByLabel('How many Early bird tickets').selectOption('1')
    await form.getByLabel('Name').fill('E2E Regular')
    await form.getByLabel(/^Email/).fill('e2e-regular@example.com')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    const pay = page.getByRole('region', { name: 'Pay for tickets' })
    await pay.getByLabel(/card number/i).fill('4111 1111 1111 1111')
    await pay.getByRole('button', { name: /^Pay/ }).click()
    await page.waitForURL(/\/tickets\/order\//)
    const orderPage = page.url()
    const code = (await page.getByTestId('ticket').locator('.font-mono').textContent())!
    const number = /CQ-\w{6}/.exec(await page.locator('main, body').first().innerText())![0]
    // The link that goes in the ticket email.
    const card = await stampCardPath(await findOrder('orders', number))

    // Off: no mention of it, and the link goes nowhere.
    await expect(page.getByTestId('stamp-note')).toHaveCount(0)
    expect((await page.goto(card))!.status()).toBe(404)

    await switchFeatures(['handStamps'])
    await page.goto(orderPage)
    await expect(page.getByTestId('stamp-note')).toContainText('Fill all 2 spots and you get 50% off your next ticket, and free coat check.')
    // Whoever typed this email in may not own it, so the page after paying never links to the card.
    await expect(page.locator('a[href*="/stamps/"]')).toHaveCount(0)

    await page.goto(card)
    await expect(page.getByTestId('stamp')).toHaveCount(0)
    await expect(page.getByTestId('stamp-status')).toHaveText('2 more nights to fill this card. Fill it and you get 50% off your next ticket, and free coat check.')

    await page.goto('/door')
    const login = page.getByRole('form', { name: 'Door login' })
    await login.getByLabel('Email').fill(doorUser.email)
    await login.getByLabel('Password').fill(doorUser.password)
    await login.getByRole('button', { name: 'Log in' }).click()
    await page.getByLabel('Ticket code').fill(code)
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'ok')
    await expect(page.getByTestId('scan-reward')).toHaveCount(0)

    await page.goto(card)
    await expect(page.getByTestId('stamp')).toHaveCount(1)
    await expect(page.getByTestId('stamp-status')).toContainText('1 more night to fill this card.')
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expectAccessible(page, 'stamp card')
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await expect(page.getByTestId('stamp-code')).toHaveCount(0)

    // Another night fills the card, which then shows a code that works at checkout.
    await page.setViewportSize(PHONE)
    await attendAnotherNight('e2e-regular@example.com')
    await page.goto(card)
    await expect(page.getByTestId('stamp-status')).toContainText("That's a full card.")
    const promo = (await page.getByTestId('stamp-code').getByText(/^STAMPS-/).textContent())!
    await expectAccessible(page, 'full stamp card')
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    await form.getByLabel('How many Early bird tickets').selectOption('2')
    await form.getByLabel('Name').fill('E2E Regular')
    await form.getByLabel(/^Email/).fill('e2e-regular@example.com')
    await form.getByLabel(/promo code/i).fill(promo)
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    // Two at $20, one of them half price, and a $1 fee on each.
    await expect(pay.getByTestId('pay-total')).toHaveText('$32.00')
    await page.goto(card)
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.getByTestId('stamp').getByRole('link', { name: 'E2E Ticketed Night' }).click()
    await expect(page).toHaveURL(new RegExp(`/events/${TICKET_EVENT_SLUG}$`))
  })
})
