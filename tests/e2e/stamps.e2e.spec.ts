import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import { stampCardPath } from '../../src/lib/stamps/service'
import config from '../../src/payload.config.js'
import { expectAccessible } from '../helpers/axe'
import { findOrder } from '../helpers/orders'
import { cleanupTickets, doorUser, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

const PHONE = { width: 390, height: 844 }

test.describe('Hand stamps', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
    const payload = await getPayload({ config })
    await payload.updateGlobal({ slug: 'ticketing-settings', data: { stampCard: { size: 2, reward: 'free coat check' } } })
    await switchFeatures([])
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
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
    await expect(page.getByTestId('stamp-note')).toContainText('Fill all 2 spots and you get free coat check.')
    // Whoever typed this email in may not own it, so the page after paying never links to the card.
    await expect(page.locator('a[href*="/stamps/"]')).toHaveCount(0)

    await page.goto(card)
    await expect(page.getByTestId('stamp')).toHaveCount(0)
    await expect(page.getByTestId('stamp-status')).toHaveText('2 more nights to fill this card. Fill it and you get free coat check.')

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
    await page.getByTestId('stamp').getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`/events/${TICKET_EVENT_SLUG}$`))
  })
})
