import { devices, expect, test, type Page } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'

import { login } from '../helpers/login'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'
import { cleanupTickets, doorUser, limitTier, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

// Runs with SQUARE_ENVIRONMENT=fake, so the card form on the event page is a plain test field.
test.describe.serial('Buying tickets and scanning them at the door', () => {
  let codes: string[] = []
  let orderUrl = ''

  test.beforeAll(async () => {
    await seedTicketedEvent()
    await seedTestUser()
  })
  // Each test (and each retry) is a different visitor. From one address, the whole suite shares the
  // checkout's limit of 10 tries in 10 minutes, and the last tests get turned away.
  test.beforeEach(async ({ page }) => {
    const part = () => 1 + Math.floor(Math.random() * 250)
    await page.setExtraHTTPHeaders({ 'cf-connecting-ip': `10.${part()}.${part()}.${part()}` })
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
    await cleanupTestUser()
  })

  test('on a phone, the bottom bar shows the price on sale and jumps to the tickets', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const bar = page.getByTestId('buy-bar')
    await expect(bar).toContainText('Early bird · $20.00')
    await bar.getByRole('link', { name: /Buy tickets/ }).click()
    await expect(page).toHaveURL(/#tickets$/)
    await expect(page.getByRole('form', { name: 'Buy tickets' }).getByRole('heading', { name: 'Tickets' })).toBeInViewport()
  })

  for (const paused of [false, true]) {
    test(paused ? 'with motion paused, Buy tickets goes straight there' : 'Buy tickets glides down to the tickets', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      if (paused) await page.addInitScript(() => localStorage.setItem('cirque-motion', 'paused'))
      await page.goto(`/events/${TICKET_EVENT_SLUG}`)
      await expect(page.locator('html')).toHaveAttribute('data-motion', paused ? 'paused' : 'on')
      // Every place the page stops at on its way down.
      await page.evaluate(() => {
        const w = window as unknown as { stops: Set<number> }
        w.stops = new Set()
        addEventListener('scroll', () => w.stops.add(Math.round(scrollY)))
      })
      await page.getByTestId('buy-bar').getByRole('link', { name: /Buy tickets/ }).click()
      const top = () => page.locator('#tickets').evaluate((el) => Math.round(el.getBoundingClientRect().top))
      await expect.poll(top).toBeLessThan(120)
      const stops = await page.evaluate(() => (window as unknown as { stops: Set<number> }).stops.size)
      if (paused) expect(stops).toBe(1)
      else expect(stops).toBeGreaterThan(3)
    })
  }

  test('a fan picks tickets, changes their mind, and the hold is given back', async ({ page }) => {
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await form.getByLabel('How many Early bird tickets').selectOption('1')
    await form.getByLabel('Name').fill('E2E Fan')
    await form.getByLabel(/^Email/).fill('e2e-fan@example.com')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()

    const pay = page.getByRole('region', { name: 'Pay for tickets' })
    await expect(pay.getByTestId('pay-total')).toHaveText('$21.00')
    await pay.getByRole('button', { name: 'Change tickets' }).click()
    // Back on step one with the details kept, and the same email can check out again.
    await expect(form.getByLabel('Name')).toHaveValue('E2E Fan')
  })

  test('a fan buys two tickets on the event page and gets QR codes', async ({ page }) => {
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await expect(form.getByTestId('tier')).toHaveCount(2)
    // The next tier is greyed out until this one sells out, and can't be picked.
    await expect(form.locator('[data-testid="tier"][data-state="locked"]')).toHaveCount(1)
    await expect(form.getByRole('combobox')).toHaveCount(1)

    await form.getByLabel('How many Early bird tickets').selectOption('2')
    await expect(form.getByTestId('total')).toHaveText('$42.00')
    await form.getByLabel('Name').fill('E2E Fan')
    await form.getByLabel(/^Email/).fill('e2e-fan@example.com')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()

    // Step two is on the same page: the card form.
    const pay = page.getByRole('region', { name: 'Pay for tickets' })
    await expect(pay.getByTestId('pay-total')).toHaveText('$42.00')
    await expect(page).toHaveURL(new RegExp(`/events/${TICKET_EVENT_SLUG}$`))
    await pay.getByLabel(/card number/i).fill('4000 0000 0000 0002')
    await pay.getByRole('button', { name: 'Pay $42.00' }).click()
    await expect(pay.getByRole('status')).toHaveText('Your card was declined. Please try another card.')
    await pay.getByLabel(/card number/i).fill('4111 1111 1111 1111')
    await pay.getByRole('button', { name: 'Pay $42.00' }).click()

    await page.waitForURL(/\/tickets\/order\//)
    orderUrl = page.url()
    await expect(page.getByRole('heading', { level: 1 })).toContainText("You're in")
    await expect(page.getByTestId('check-junk')).toHaveText("Can't see the email? Check your junk or spam folder.")
    const tickets = page.getByTestId('ticket')
    await expect(tickets).toHaveCount(2)
    await expect(tickets.first().locator('svg')).toBeVisible()
    codes = await tickets.locator('.font-mono').allTextContents()
    expect(codes).toHaveLength(2)

    const png = await page.request.get(`/tickets/qr/${codes[0]}`)
    expect(png.headers()['content-type']).toBe('image/png')
  })

  test('a fan who has reached the per-person limit is refused, but can see why', async ({ page }) => {
    await limitTier('Early bird', 2)
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await expect(form.getByText('Limit 2 per person')).toBeVisible()
    await expect(form.getByLabel('How many Early bird tickets').locator('option')).toHaveText(['0', '1', '2'])
    await form.getByLabel('How many Early bird tickets').selectOption('1')
    await form.getByLabel('Name').fill('E2E Fan')
    // This email bought two in the test above.
    await form.getByLabel(/^Email/).fill('e2e-fan@example.com')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    await expect(form.getByRole('status')).toHaveText('Early bird is limited to 2 per person, and this email already has 2.')

    // They can still buy tickets for friends: the next tier is open alongside the limited one.
    await form.getByLabel('How many Early bird tickets').selectOption('0')
    await form.getByLabel('How many Tier 1 tickets').selectOption('3')
    await expect(form.getByTestId('total')).toHaveText('$93.00')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    const pay = page.getByRole('region', { name: 'Pay for tickets' })
    await expect(pay.getByTestId('pay-total')).toHaveText('$93.00')
    await pay.getByRole('button', { name: 'Change tickets' }).click()
    await expect(form.getByLabel('Name')).toHaveValue('E2E Fan')
    await limitTier('Early bird', null)
  })

  test('on an iPhone, each ticket can be added to Apple Wallet; elsewhere it is not offered', async ({ browser, page, baseURL }) => {
    await page.goto(orderUrl)
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    await expect(page.getByRole('link', { name: /Apple Wallet/ })).toHaveCount(0)

    const { userAgent, viewport } = devices['iPhone 15']
    await switchFeatures([])
    const phone = await browser.newContext({ userAgent, viewport, baseURL })
    const mobile = await phone.newPage()
    await mobile.goto(orderUrl)
    await expect(mobile.getByTestId('ticket')).toHaveCount(2)
    await expect(mobile.getByRole('link', { name: /Apple Wallet/ })).toHaveCount(0)

    // Switched on, it shows on the next visit.
    await switchFeatures(['appleWallet'])
    await mobile.reload()
    const links = mobile.getByRole('link', { name: /Add to Apple Wallet: ticket \d/ })
    await expect(links).toHaveCount(2)

    const res = await mobile.request.get((await links.first().getAttribute('href'))!)
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toBe('application/vnd.apple.pkpass')
    const files = unzipSync(new Uint8Array(await res.body()))
    expect(files.signature.length).toBeGreaterThan(0)
    expect(JSON.parse(strFromU8(files['pass.json'])).barcodes[0].message).toBe(codes[0])
    expect((await mobile.request.get('/tickets/wallet/ZZZZZZZZZZZZZZZZZZZZ')).status()).toBe(404)
    await phone.close()
    await switchFeatures([])
  })

  test('a bad promo code is refused on the event page', async ({ page }) => {
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await form.getByLabel('How many Early bird tickets').selectOption('1')
    await form.getByLabel('Name').fill('E2E Fan')
    await form.getByLabel(/^Email/).fill('e2e-fan@example.com')
    await form.getByLabel(/promo code/i).fill('NOTACODE')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    await expect(form.getByRole('status')).toHaveText("That promo code doesn't exist.")

    // Everything else is still filled in, so fixing the code is enough to carry on.
    await expect(form.getByLabel('How many Early bird tickets')).toHaveValue('1')
    await expect(form.getByRole('checkbox')).toBeChecked()
    await form.getByLabel(/promo code/i).fill('')
    await form.getByRole('button', { name: /continue to payment/i }).click()
    const pay = page.getByRole('region', { name: 'Pay for tickets' })
    await expect(pay.getByRole('heading', { name: 'Payment' })).toBeFocused()
    await pay.getByRole('button', { name: 'Change tickets' }).click()
    await expect(form.getByLabel('Name')).toHaveValue('E2E Fan')
  })

  test('an admin pastes a guest list on the event', async ({ browser }) => {
    await switchFeatures([])
    const page: Page = await (await browser.newContext()).newPage()
    await login({ page, user: testUser })
    const { docs } = await (await page.request.get(`/api/events?where[slug][equals]=${TICKET_EVENT_SLUG}`)).json()
    await page.goto(`/admin/collections/events/${docs[0].id}`)
    const openTickets = () => page.getByRole('button', { name: 'Tickets', exact: true }).click()
    await openTickets()
    await expect(page.getByLabel(/^Ticket link/)).toBeVisible()
    await expect(page.getByLabel('Add guests')).toHaveCount(0)
    await expect(page.locator('#field-guests')).toHaveCount(0)

    // Switched on, it shows on the next visit.
    await switchFeatures(['guestList'])
    await page.reload()
    await openTickets()
    await page.getByLabel('Add guests').fill('E2E Solo\nE2E Group +2, with DJ Nova')
    await page.getByRole('button', { name: 'Add to guest list' }).click()
    await expect(page.getByText('Added 2 guests.')).toBeVisible()
    await page.goto(`/admin/collections/events/${docs[0].id}/overview`)
    await expect(page.getByTestId('event-guests')).toContainText('0 of 4 in')
  })

  test('door staff log in on /door and scan a ticket once', async ({ page }) => {
    await switchFeatures([])
    await page.goto('/door')
    // The door page is plain: no site navigation or footer, black background.
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
    await expect(page.locator('footer')).toHaveCount(0)
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)')
    const form = page.getByRole('form', { name: 'Door login' })
    await form.getByLabel('Email').fill(doorUser.email)
    await form.getByLabel('Password').fill(doorUser.password)
    const renewed = page.waitForResponse('**/api/users/refresh-token')
    await form.getByRole('button', { name: 'Log in' }).click()
    await expect(page.getByText(`Logged in as ${doorUser.email}`)).toBeVisible()
    // The scanner renews the login, so staff aren't logged out partway through a night.
    const renewal = await renewed
    expect(renewal.status()).toBe(200)
    expect(await renewal.headerValue('set-cookie')).toContain('payload-token=')
    // Tonight's event is picked already.
    await expect(page.getByLabel('Event').locator('option:checked')).toContainText('E2E Ticketed Night')

    // Nothing runs off the side of a phone screen, even with a long event name.
    await page.setViewportSize({ width: 375, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)

    await page.getByLabel('Ticket code').fill(codes[0])
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'ok')
    await expect(page.getByTestId('scan-result')).toContainText('E2E Fan')
    // The green screen clears itself, ready for the next person.
    await expect(page.getByTestId('scan-result')).toHaveCount(0)

    await page.getByLabel('Ticket code').fill(codes[0])
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'already')
    await page.getByRole('button', { name: 'Next' }).click()

    await page.getByLabel('Ticket code').fill('ZZZZZZZZZZZZZZZZZZZZ')
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'invalid')
    await page.getByRole('button', { name: 'Next' }).click()

    // Someone without their QR code is found by email and let in from the list.
    const lookup = page.getByRole('region', { name: 'Find a ticket' })
    await expect(lookup).toHaveCount(0)
    await switchFeatures(['doorLookup'])
    await page.reload()
    await lookup.getByRole('searchbox').fill('e2e-fan@example')
    await lookup.getByRole('button', { name: 'Find', exact: true }).click()
    await expect(lookup.getByText('Already in')).toHaveCount(1)
    await expect(lookup.getByText('e2e-fan@example.com')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await lookup.getByRole('button', { name: /^Let in E2E Fan/ }).first().click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'ok')
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(lookup.getByText('Already in')).toHaveCount(2)

    // With only the guest list on, the search finds guests but no tickets, and a group can come in bit by bit.
    await switchFeatures(['guestList'])
    await page.reload()
    await lookup.getByRole('searchbox').fill('e2e fan')
    await lookup.getByRole('button', { name: 'Find', exact: true }).click()
    await expect(lookup.getByText(/No guests found/)).toBeVisible()
    await lookup.getByRole('searchbox').fill('e2e group')
    await lookup.getByRole('button', { name: 'Find', exact: true }).click()
    await expect(lookup.getByText('with DJ Nova')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    await lookup.getByRole('button', { name: 'Let in 1 for E2E Group' }).click()
    await expect(page.getByTestId('scan-result')).toContainText('1 of 3 in')
    await page.getByRole('button', { name: 'Next' }).click()
    await lookup.getByRole('button', { name: 'Let in all 2 for E2E Group' }).click()
    await expect(page.getByTestId('scan-result')).toHaveAttribute('data-result', 'ok')
    await page.getByRole('button', { name: 'Next' }).click()
    await expect(lookup.getByText('Already in')).toHaveCount(1)
    await switchFeatures([])

    // Door staff can't get into the admin or the accounts.
    await page.goto('/admin')
    await expect(page.getByRole('link', { name: 'Accounts' })).toHaveCount(0)
    expect((await page.request.get('/api/accounting/export.csv')).status()).toBe(403)
    await page.goto('/admin/accounting')
    await expect(page).toHaveURL(/\/door$/)
    await expect(page.getByText('Ticket sales')).toHaveCount(0)
  })

  test('the door scanner installs as an app and says so when there is no signal', async ({ page, context }) => {
    await page.goto('/door')
    // Everything a phone needs to install it is really served, icons included.
    const href = await page.locator('link[rel="manifest"]').getAttribute('href')
    const res = await page.request.get(href!)
    expect(res.status()).toBe(200)
    const manifest = await res.json()
    expect(manifest).toMatchObject({ start_url: '/door', display: 'standalone' })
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
    // Back by itself once the signal returns.
    await context.setOffline(false)
    await expect(page.getByRole('form', { name: 'Door login' })).toBeVisible()

    // The public site doesn't get the door app or its service worker.
    await page.goto('/')
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0)
    expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull()
  })

  test('the accounts page shows the sale', async ({ browser }) => {
    const page: Page = await (await browser.newContext()).newPage()
    await login({ page, user: testUser })
    await page.goto('/admin/accounting')
    await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible()
    const row = page.getByRole('row', { name: /E2E Ticketed Night/ })
    await expect(row).toContainText('$42.00')
    const csv = await page.request.get('/api/accounting/export.csv')
    expect(csv.status()).toBe(200)
    expect(await csv.text()).toContain('E2E Ticketed Night')
    await page.context().close()
  })

  test('the accounts page switches period and fits a phone', async ({ browser }) => {
    const page: Page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
    await login({ page, user: testUser })
    await page.goto('/admin/accounting')
    const periods = page.getByRole('navigation', { name: 'Period' })
    await expect(periods.getByRole('link', { name: 'All time' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('row', { name: /E2E Ticketed Night/ })).toBeVisible()
    const spare = await page
      .getByRole('region', { name: 'Accounts by event' })
      .evaluate((el) => el.clientWidth - el.scrollWidth)
    expect(spare).toBeGreaterThanOrEqual(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    await periods.getByRole('link', { name: 'This month' }).click()
    await expect(page).toHaveURL(/from=\d{4}-\d{2}-01&to=/)
    await expect(periods.getByRole('link', { name: 'This month' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByLabel('From', { exact: true })).toHaveValue(/-01$/)
    await expect(page.getByRole('row', { name: /E2E Ticketed Night/ })).toContainText('$42.00')

    // A stretch with no sales says so, rather than showing an empty table.
    await page.getByLabel('From', { exact: true }).fill('2001-01-01')
    await page.getByLabel('To', { exact: true }).fill('2001-01-31')
    await page.getByRole('button', { name: 'Show dates' }).click()
    await expect(page.getByText('Nothing in this period yet.')).toBeVisible()
    await page.context().close()
  })

  test('orders, tickets and accounts are private', async ({ request }) => {
    for (const path of ['/api/orders', '/api/tickets', '/api/guests', '/api/promo-codes', '/api/ledger-entries']) {
      expect((await request.get(path)).status(), path).toBe(403)
    }
    expect((await request.get('/api/accounting/export.csv')).status()).toBe(401)
    expect((await request.post('/api/door/search', { data: { query: 'fan', eventId: 1 } })).status()).toBe(401)
    expect((await request.post('/api/door/guest-check-in', { data: { guestId: 1, eventId: 1 } })).status()).toBe(401)
    expect((await request.post('/api/door/check-in', { data: { code: codes[0] } })).status()).toBe(401)
  })
})
