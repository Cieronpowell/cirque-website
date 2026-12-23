import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { expectAccessible } from '../helpers/axe'
import { login } from '../helpers/login'
import { findSubscriber } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const email = `e2e-news-${Date.now()}@example.com`
const PHONE = { width: 390, height: 844 }

test.describe('Newsletter export and unsubscribe', () => {
  test.beforeAll(async () => {
    const payload = await getPayload({ config })
    await payload.create({ collection: 'subscribers', data: { email, name: 'E2E Reader' } })
    await seedTestUser()
    await switchFeatures([])
  })
  test.afterAll(async () => {
    await switchFeatures([])
    const payload = await getPayload({ config })
    await payload.delete({ collection: 'subscribers', where: { email: { equals: email } } })
    await cleanupTestUser()
  })

  test('an admin downloads the list, and a reader unsubscribes with the link in it', async ({ page, browser }) => {
    await login({ page, user: testUser })
    await page.goto('/admin/collections/subscribers')
    const button = page.getByRole('link', { name: 'Download the mailing list' })
    await expect(page.getByRole('heading', { name: 'Signups' })).toBeVisible()
    await expect(button).toHaveCount(0)
    expect((await page.request.get('/api/newsletter/subscribed.csv')).status()).toBe(403)

    await switchFeatures(['newsletterExport'])
    await page.setViewportSize(PHONE)
    await page.reload()
    await expect(button).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    const downloading = page.waitForEvent('download')
    await button.click()
    expect((await downloading).suggestedFilename()).toBe('cirque-newsletter-subscribed.csv')

    const csv = await (await page.request.get('/api/newsletter/subscribed.csv')).text()
    const link = new URL(csv.split('\n').find((l) => l.startsWith(email))!.split(',').at(-1)!)

    // The reader isn't logged in. Opening the link alone must not unsubscribe them.
    const reader = await (await browser.newContext({ viewport: { width: 320, height: 640 } })).newPage()
    const res = await reader.goto(link.pathname)
    expect(res!.headers()['referrer-policy']).toBe('same-origin')
    await expect(reader.getByText('e•••@example.com')).toBeVisible()
    await expect(reader.getByText(email)).toHaveCount(0)
    await expect(reader.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expectAccessible(reader, 'unsubscribe page')
    expect(await reader.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    expect((await findSubscriber(email))?.unsubscribedAt).toBeFalsy()

    await reader.getByRole('button', { name: 'Unsubscribe' }).click()
    await expect(reader.getByRole('heading', { name: "You're unsubscribed" })).toBeFocused()
    await expectAccessible(reader, 'unsubscribed')
    expect((await findSubscriber(email))?.unsubscribedAt).toBeTruthy()
    await reader.reload()
    await expect(reader.getByRole('heading', { name: "You're unsubscribed" })).toBeVisible()
    expect(await (await page.request.get('/api/newsletter/subscribed.csv')).text()).not.toContain(email)
    expect(await (await page.request.get('/api/newsletter/unsubscribed.csv')).text()).toContain(email)

    // Typing their email into the signup form doesn't put them back. Their own link does.
    await page.goto('/signup')
    const form = page.getByRole('form', { name: 'Newsletter signup' })
    await form.getByLabel('Your email').fill(email)
    await form.getByRole('button', { name: 'Subscribe' }).click()
    await expect(form.getByText(/You're in/)).toBeVisible()
    expect((await findSubscriber(email))?.unsubscribedAt).toBeTruthy()

    await reader.getByRole('button', { name: 'Put me back on the list' }).click()
    await expect(reader.getByRole('heading', { name: "You're back on the list" })).toBeFocused()
    expect((await findSubscriber(email))?.unsubscribedAt).toBeFalsy()
    await reader.context().close()
  })

  test('a link that is not real says so, and the export is private', async ({ page }) => {
    await page.goto(`/unsubscribe/1-${'0'.repeat(32)}`)
    await expect(page.getByRole('heading', { name: "This link doesn't work" })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Unsubscribe' })).toHaveCount(0)
    await expectAccessible(page, 'bad unsubscribe link')
    for (const list of ['subscribed', 'unsubscribed']) {
      expect((await page.request.get(`/api/newsletter/${list}.csv`)).status()).toBe(401)
    }
  })
})
