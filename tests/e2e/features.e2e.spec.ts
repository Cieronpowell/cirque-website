import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'

const password = 'e2e-features-pass-1'
const boss = { email: 'e2e-super@example.com', password }
const admin = { email: 'e2e-plain-admin@example.com', password }

const removeLogins = async () => {
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { email: { in: [boss.email, admin.email] } } })
}

test.describe('Feature switches', () => {
  test.beforeAll(async () => {
    await removeLogins()
    const payload = await getPayload({ config })
    await payload.create({ collection: 'users', data: { ...boss, role: 'superadmin' } })
    await payload.create({ collection: 'users', data: { ...admin, role: 'admin' } })
    await switchFeatures([])
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await removeLogins()
  })

  test('a super admin switches a feature on, and it stays on', async ({ page }) => {
    await login({ page, user: boss })
    await expect(page.locator('a[href="/admin/globals/feature-flags"]').first()).toBeAttached()
    await page.goto('/admin/globals/feature-flags')
    const wallet = page.getByRole('switch', { name: 'Apple Wallet tickets' })
    await expect(wallet).not.toBeChecked()
    await wallet.check()
    const saved = page.waitForResponse((r) => r.url().includes('/api/globals/feature-flags') && r.request().method() === 'POST')
    await page.getByRole('button', { name: 'Save' }).click()
    expect((await saved).status()).toBe(200)
    await page.reload()
    await expect(wallet).toBeChecked()
  })

  test('an ordinary admin sees no Features page and cannot pick the super admin role', async ({ page }) => {
    await login({ page, user: admin })
    await expect(page.locator('a[href="/admin/collections/users"]').first()).toBeAttached()
    await expect(page.locator('a[href="/admin/globals/feature-flags"]')).toHaveCount(0)
    await page.goto('/admin/globals/feature-flags')
    await expect(page.getByRole('switch')).toHaveCount(0)

    await page.goto('/admin/collections/users/create')
    await page.locator('#field-role .rs__control').click()
    await expect(page.getByRole('option', { name: /Door staff/ })).toBeVisible()
    await expect(page.getByRole('option', { name: /Super admin/ })).toHaveCount(0)
  })
})
