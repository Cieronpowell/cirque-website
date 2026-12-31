import { expect, test } from '@playwright/test'

import { cleanupContent, seedContent } from '../helpers/seedContent'
import { cleanupTickets, seedTicketedEvent } from '../helpers/seedTickets'

test.describe('Links, headers and what the public can reach', () => {
  test.beforeAll(async () => {
    await seedContent()
    await seedTicketedEvent()
  })
  test.afterAll(async () => {
    await cleanupTickets()
    await cleanupContent()
  })

  test('every link on the site leads somewhere', async ({ page, baseURL }) => {
    const broken: string[] = []
    page.on('pageerror', (e) => broken.push(`${page.url()}: ${e.message}`))
    const queue = ['/']
    const from = new Map([['/', 'start']])
    while (queue.length) {
      const path = queue.shift()!
      const res = await page.goto(path)
      if (res?.status() !== 200) broken.push(`${path} (linked from ${from.get(path)}): ${res?.status()}`)
      for (const href of await page.locator('a[href]').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))) {
        const url = new URL(href)
        const next = url.pathname + url.search
        if (!href.startsWith(baseURL!) || from.has(next)) continue
        from.set(next, path)
        // Photos are files, not pages: just check they're there.
        if (next.startsWith('/api/media/file/')) {
          const file = await page.request.get(next)
          if (file.status() !== 200) broken.push(`${next} (linked from ${path}): ${file.status()}`)
        } else queue.push(next)
      }
    }
    expect(broken).toEqual([])
    expect(from.size).toBeGreaterThan(10)
  })

  test('sends security headers on pages, the admin and the API', async ({ request }) => {
    for (const path of ['/', '/admin/login', '/door', '/api/events?limit=1']) {
      const headers = (await request.get(path)).headers()
      expect(headers['content-security-policy'], path).toContain("frame-ancestors 'self'")
      expect(headers['x-content-type-options'], path).toBe('nosniff')
      expect(headers['x-powered-by'] ?? '', path).not.toContain('Next')
    }
    expect((await request.get('/tickets/order/nope')).headers()['referrer-policy']).toBe('same-origin')
  })

  test('keeps private collections and the photo library closed to visitors', async ({ request }) => {
    for (const path of ['orders', 'tickets', 'guests', 'waitlist', 'ticket-offers', 'promo-codes', 'ledger-entries', 'subscribers', 'contacts', 'users', 'media', 'globals/ticketing-settings', 'globals/legal-pages', 'globals/getting-home']) {
      expect((await request.get(`/api/${path}`)).status(), path).toBe(403)
    }
    const venues = await (await request.get('/api/venues?limit=50')).text()
    expect(venues).toContain('E2E The GLC')
    expect(venues).not.toContain('E2E secret contact')
  })

  test('sends anyone not logged in away from the accounts', async ({ page }) => {
    await page.goto('/admin/accounting')
    await expect(page).toHaveURL(/\/admin\/login/)
  })

  test('has an icon, a title on missing pages, and rules for search engines', async ({ page, request }) => {
    const res = await page.goto('/no-such-page')
    expect(res?.status()).toBe(404)
    await expect(page).toHaveTitle('Page not found · The Cirque Whistler')
    const icon = await page.locator('link[rel="icon"]').first().getAttribute('href')
    expect((await request.get(icon!)).status()).toBe(200)
    const robots = await (await request.get('/robots.txt')).text()
    for (const path of ['/admin', '/door', '/tickets/']) expect(robots).toContain(`Disallow: ${path}`)
  })
})
