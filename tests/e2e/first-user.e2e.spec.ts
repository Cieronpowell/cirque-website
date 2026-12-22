import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { assertSafeToWipeUsers } from '../helpers/safety'

// The very first visit to a new site's /admin: no users yet, so Payload asks for the first admin.
// Runs against the built Worker in CI, the same way it runs on dev.cirquewhis.com.
const firstAdmin = { email: `first-admin-${Date.now()}@example.com`, password: 'Fresh-site-pass-1' }

// This spec empties the users table, so it refuses to run anywhere but the local test database.
const deleteAllUsers = async () => {
  assertSafeToWipeUsers()
  const payload = await getPayload({ config })
  await payload.delete({ collection: 'users', where: { id: { exists: true } } })
}

test.describe('First admin signup on a fresh site', () => {
  // The second test needs the admin the first one creates.
  test.describe.configure({ mode: 'serial' })
  test.beforeAll(deleteAllUsers)
  test.afterAll(deleteAllUsers)

  test('the first visitor to /admin can create the admin account and lands on the dashboard', async ({
    page,
  }) => {
    await page.goto('/admin')
    await page.waitForURL(/\/admin\/create-first-user/)
    // Wait for the form to hydrate, otherwise the browser submits it as a plain POST. The page
    // gives no other reliable signal (the Create button is enabled before hydration, and
    // /api/users/me is fetched on /admin before the redirect), so wait for the network to settle.
    await page.waitForLoadState('networkidle')
    await page.locator('#field-email').fill(firstAdmin.email)
    await page.locator('#field-password').fill(firstAdmin.password)
    await page.locator('#field-confirm-password').fill(firstAdmin.password)

    const register = page.waitForResponse((res) => res.url().endsWith('/api/users/first-register'))
    await page.getByRole('button', { name: 'Create' }).click()
    const res = await register
    expect(res.status()).toBe(200)

    await page.waitForURL(/\/admin\/?$/)
    await expect(page.locator('span[title="Dashboard"]')).toBeVisible()
    // Whoever sets the site up is its super admin.
    const { user } = (await (await page.request.get('/api/users/me')).json()) as { user: { role: string } }
    expect(user.role).toBe('superadmin')
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0)
  })

  test('once an admin exists, nobody else can use first-user signup', async ({ request }) => {
    const res = await request.post('/api/users/first-register', {
      data: { email: 'intruder@example.com', password: 'Intruder-pass-1', 'confirm-password': 'Intruder-pass-1' },
    })
    expect(res.status()).toBe(403)
  })
})
