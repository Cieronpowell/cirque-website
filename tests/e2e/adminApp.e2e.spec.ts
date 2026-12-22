import { expect, test, type Page } from '@playwright/test'

import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

/** Addresses covered by a registered service worker. */
const workerScopes = (page: Page) =>
  page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname).sort())

test.describe('Admin app', () => {
  test.beforeAll(async () => {
    await seedTestUser()
    await switchFeatures([])
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTestUser()
  })

  test('installs next to the door scanner, says when there is no signal, and can be switched off', async ({ page, context }) => {
    await switchFeatures(['adminApp'])
    await login({ page, user: testUser })

    // Everything a phone needs to install it is really served, icons included.
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    const res = await page.request.get(href!)
    expect(res.status()).toBe(200)
    const manifest = await res.json()
    expect(manifest).toMatchObject({ id: '/admin', start_url: '/admin', display: 'standalone' })
    const appleIcon = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
    for (const src of [appleIcon!, ...manifest.icons.map((i: { src: string }) => i.src)]) {
      const icon = await page.request.get(src)
      expect(icon.status(), src).toBe(200)
      expect(icon.headers()['content-type'], src).toBe('image/png')
    }

    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible()
    // Back by itself once the signal returns, still logged in.
    await context.setOffline(false)
    await expect(page.locator('.cirque-home')).toBeVisible()

    // The door scanner keeps its own manifest and service worker.
    await page.goto('/door')
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/door.webmanifest')
    await expect.poll(() => workerScopes(page)).toEqual(['/admin', '/door'])

    await switchFeatures([])
    await page.goto('/admin')
    await expect(page.locator('.cirque-home')).toBeVisible()
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0)
    await expect.poll(() => workerScopes(page)).toEqual(['/door'])
  })

  test('Home shows an iPhone how to add it, only while the feature is on', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 320, height: 844 } })
    // Only Safari on iPhone and iPad has this, and it is false until the app is installed.
    await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: false }))
    const page = await context.newPage()
    const tip = page.getByRole('region', { name: 'Use the admin as an app' })

    await login({ page, user: testUser })
    await expect(page.locator('.cirque-home')).toBeVisible()
    await expect(tip).toHaveCount(0)

    await switchFeatures(['adminApp'])
    await page.reload()
    await expect(tip).toContainText('Add to Home Screen')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)

    await tip.getByRole('button', { name: 'Not now' }).click()
    await expect(tip).toHaveCount(0)
    await page.reload()
    await expect(page.locator('.cirque-home')).toBeVisible()
    await expect(tip).toHaveCount(0)
    await context.close()
  })
})
