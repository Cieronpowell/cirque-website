import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { expectAccessible } from '../helpers/axe'
import { login } from '../helpers/login'
import { cleanupTickets, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const PAGES = ['/privacy', '/terms']

test.describe('Privacy and terms pages', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
    await seedTestUser()
  })
  test.afterAll(async () => {
    await switchFeatures([])
    const payload = await getPayload({ config })
    await payload.updateGlobal({ slug: 'legal-pages', data: { privacyOfficer: '' } })
    await cleanupTickets()
    await cleanupTestUser()
  })

  test('do not exist, and nothing links to them, while switched off', async ({ page }) => {
    await switchFeatures([])
    for (const path of PAGES) expect((await page.goto(path))?.status(), path).toBe(404)
    for (const path of ['/', '/signup', `/events/${TICKET_EVENT_SLUG}`]) {
      await page.goto(path)
      await expect(page.locator('a[href="/privacy"], a[href="/terms"]'), path).toHaveCount(0)
    }
  })

  test('open from the footer, the mailing list form and the ticket checkout', async ({ page, context }) => {
    await switchFeatures(['legalPages'])
    await page.goto('/')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Terms' }).click()
    await expect(page).toHaveTitle('Terms · The Cirque Whistler')
    // The refund policy is the one fans agree to at checkout.
    await expect(page.getByRole('heading', { name: 'Ticket refunds' })).toBeVisible()
    await expect(page.getByText(/All sales are final/)).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Merch returns' })).toHaveCount(0)

    await page.goto('/signup')
    await page.getByRole('link', { name: 'privacy page' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible()

    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const opened = context.waitForEvent('page')
    await page.getByRole('form', { name: 'Buy tickets' }).getByRole('link', { name: /terms/ }).click()
    await expect(await opened).toHaveURL(/\/terms$/)
    // Reading the terms doesn't tick the box.
    await expect(page.getByRole('checkbox', { name: /I agree to the terms/ })).not.toBeChecked()
  })

  test('show the merch returns policy once the shop is on', async ({ page }) => {
    await switchFeatures(['legalPages', 'merchShop'])
    await page.goto('/terms')
    await expect(page.getByRole('heading', { name: 'Merch returns' })).toBeVisible()
  })

  test('pass the accessibility checks and fit a narrow phone', async ({ page }) => {
    await switchFeatures(['legalPages'])
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 })
      for (const path of [...PAGES, '/signup', `/events/${TICKET_EVENT_SLUG}`]) {
        await page.goto(path)
        await expectAccessible(page, `${path} at ${width}px`)
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}px`).toBeLessThanOrEqual(width)
      }
    }
  })

  test('are edited in the admin', async ({ page }) => {
    await switchFeatures(['legalPages'])
    await login({ page, user: testUser })
    await page.goto('/admin/globals/legal-pages')
    // The starting text opens in the editor, ready to change.
    await expect(page.getByRole('heading', { name: 'What we collect' })).toBeVisible()
    await page.getByLabel('Privacy Officer').fill('Sam Lee')
    const saved = page.waitForResponse((r) => r.url().includes('/api/globals/legal-pages') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Save' }).click()
    expect((await saved).status()).toBe(200)
    await page.goto('/privacy')
    await expect(page.getByText('Sam Lee')).toBeVisible()
  })
})
