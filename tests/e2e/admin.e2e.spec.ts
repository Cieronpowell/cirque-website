import { expect, test, type Page } from '@playwright/test'

import { cleanupContent, seedContent } from '../helpers/seedContent'
import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

test.describe('Admin panel', () => {
  let page: Page

  test.beforeAll(async ({ browser }) => {
    await seedTestUser()
    page = await (await browser.newContext()).newPage()
    await login({ page, user: testUser })
  })

  test.afterAll(async () => {
    await cleanupTestUser()
    await cleanupContent()
  })

  test('dashboard lists the Cirque collections', async () => {
    await page.goto('/admin')
    for (const name of ['Events', 'DJs', 'Pages', 'Galleries', 'Merch', 'Signups', 'Site settings']) {
      await expect(page.getByRole('link', { name, exact: true }).first()).toBeVisible()
    }
  })

  test('an event published in the admin appears on the site', async () => {
    const title = `E2E Admin Event ${Date.now()}`
    await page.goto('/admin/collections/events/create')
    await page.locator('#field-title').fill(title)
    const date = page.locator('#field-date input').first()
    await date.fill('12/31/2099 10:00 PM')
    await date.press('Enter')
    await page.locator('#field-slug').fill(`e2e-admin-${Date.now()}`)
    await page.getByRole('button', { name: 'Publish changes' }).click()
    // Saving moves from /create to the new document's own URL.
    await page.waitForURL(/\/admin\/collections\/events\/\d+/)

    await page.goto('/events')
    await expect(page.getByText(title)).toBeVisible()

    // Its photo gallery only arrives once the event has ended.
    await page.goto('/admin/collections/galleries')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Galleries')
    await expect(page.getByRole('link', { name: title })).toHaveCount(0)
  })

  test('a DJ added in the admin gets a profile and appears on the DJs page', async () => {
    const name = `E2E Admin DJ ${Date.now()}`
    await page.goto('/admin/collections/djs/create')
    await page.locator('#field-name').fill(name)
    await page.locator('#field-shortBio').fill('Made in the admin.')
    await page.locator('#field-links__soundcloud').fill('https://soundcloud.com/e2e-admin')
    await page.getByRole('button', { name: 'Save' }).click()
    await page.waitForURL(/\/admin\/collections\/djs\/\d+/)

    await page.goto('/djs')
    await page.getByTestId('dj-card').filter({ hasText: name }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page.getByRole('link', { name: `${name} on SoundCloud` })).toBeVisible()
  })

})

test.describe('Public API privacy (no login)', () => {
  test.beforeAll(async () => {
    await seedContent()
  })
  test.afterAll(async () => {
    await cleanupContent()
  })

  test('signups are not readable over REST', async ({ request }) => {
    expect((await request.get('/api/subscribers')).status()).toBe(403)
  })

  test('signups cannot be created over REST', async ({ request }) => {
    const res = await request.post('/api/subscribers', { data: { email: 'e2e-rest@example.com' } })
    expect(res.status()).toBe(403)
  })

  test('draft events are hidden over REST, even when asking for drafts', async ({ request }) => {
    const res = await request.get('/api/events?draft=true&where[slug][equals]=e2e-secret-draft')
    expect(res.ok()).toBe(true)
    expect((await res.json()).totalDocs).toBe(0)
  })

  test('event version history is private', async ({ request }) => {
    expect((await request.get('/api/events/versions')).status()).toBe(403)
  })

  test('the gallery job endpoint refuses callers without the job token', async ({ request }) => {
    const res = await request.post('/api/cron/galleries', { headers: { authorization: 'Cron guess' } })
    expect(res.status()).toBe(401)
  })

  test('GraphQL is switched off', async ({ request }) => {
    const res = await request.post('/api/graphql', { data: { query: '{ Subscribers { docs { email } } }' } })
    expect(res.ok()).toBe(false)
    expect(await res.text()).not.toContain('@')
  })
})
