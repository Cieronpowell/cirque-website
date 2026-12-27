import { expect, test } from '@playwright/test'

import { throughAccess } from './site'

// Run just after each deploy. Goes by what every page always has, since the team can change the words.
const PAGES = ['/', '/events', '/djs', '/gallery', '/merch', '/about']

test.beforeEach(({ page, baseURL }) => throughAccess(page, baseURL!))

test('the site is up and can read its database', async ({ page }) => {
  const res = (await page.goto('/api/health'))!
  expect(res.status()).toBe(200)
  expect(await res.json()).toEqual({ ok: true })
})

for (const path of PAGES) {
  test(`${path} opens without errors`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const res = await page.goto(path)
    expect(res!.status()).toBe(200)
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeAttached()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('footer')).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('an event page opens from the events list', async ({ page }) => {
  await page.goto('/events')
  const link = page.locator('main a[href^="/events/"]').first()
  test.skip((await link.count()) === 0, 'No events yet')
  const href = (await link.getAttribute('href'))!
  expect((await page.goto(href))!.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('the admin and the door ask for a login', async ({ page }) => {
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.locator('#field-email')).toBeVisible()
  await page.goto('/door')
  await expect(page.getByRole('form', { name: 'Door login' })).toBeVisible()
})
