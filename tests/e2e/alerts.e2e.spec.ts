import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const title = 'E2E order: the ticket email failed'

const clear = async () => {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'alerts', where: { title: { equals: title } } })
}

test.describe('Problem alerts', () => {
  test.beforeAll(async () => {
    await seedTestUser()
    await clear()
    const payload = await getPayload({ config })
    await payload.create({ collection: 'alerts', data: { title, kind: 'email', key: 'e2e-alert', link: '/admin/collections/orders', status: 'open' } })
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await clear()
    await cleanupTestUser()
  })

  test('are hidden while the feature is off', async ({ page }) => {
    await switchFeatures([])
    await login({ page, user: testUser })
    await page.goto('/admin')
    await expect(page.getByRole('heading', { name: /Needs you/ })).toBeVisible()
    await expect(page.getByText(title)).toHaveCount(0)
    await expect(page.locator('a[href="/admin/collections/alerts"]')).toHaveCount(0)
  })

  test('show on Home, lead to the order, and go away once marked as fixed', async ({ page }) => {
    await switchFeatures(['problemAlerts'])
    await login({ page, user: testUser })
    await page.goto('/admin')
    const item = page.getByRole('listitem').filter({ hasText: title })
    await item.getByRole('link', { name: 'Take a look' }).click()
    await expect(page.getByRole('link', { name: 'Go to it' })).toHaveAttribute('href', '/admin/collections/orders')

    await page.locator('#field-status .rs__control').click()
    await page.getByRole('option', { name: 'Fixed', exact: true }).click()
    const saved = page.waitForResponse((r) => r.url().includes('/api/alerts/') && r.request().method() === 'PATCH')
    await page.locator('#action-save').click()
    expect((await saved).status()).toBe(200)

    await page.goto('/admin')
    await expect(page.getByRole('heading', { name: /Needs you/ })).toBeVisible()
    await expect(page.getByText(title)).toHaveCount(0)
  })
})
