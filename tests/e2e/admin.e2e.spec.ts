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
    for (const name of ['Events', 'Pages', 'Gallery', 'Merch', 'Signups', 'Site settings']) {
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

  test('signups and drafts are hidden over GraphQL', async ({ request }) => {
    const res = await request.post('/api/graphql', {
      data: {
        query: `{
          Subscribers { docs { email } }
          Events(draft: true, where: { slug: { equals: "e2e-secret-draft" } }) { totalDocs }
        }`,
      },
    })
    const body = await res.json()
    expect(body.data?.Subscribers ?? null).toBeNull()
    expect(JSON.stringify(body.errors ?? [])).toMatch(/not allowed|forbidden/i)
    expect(body.data?.Events?.totalDocs ?? 0).toBe(0)
  })
})
