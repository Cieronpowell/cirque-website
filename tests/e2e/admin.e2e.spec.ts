import { expect, test, type Page } from '@playwright/test'

import { cleanupContent, resetSiteSettings, seedContent, seedDraftTonight, seedLinkedEvent, seedTieredEvent, seedVenueEvent } from '../helpers/seedContent'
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

  test('dashboard lists the collections', async () => {
    await page.goto('/admin')
    for (const name of ['Events', 'DJs', 'Pages', 'Team members', 'Galleries', 'Merch', 'Signups', 'Site settings']) {
      await expect(page.getByRole('link', { name, exact: true }).first()).toBeVisible()
    }
  })

  test('the admin is dark, grouped by job, and leads with Add an event', async () => {
    await page.goto('/admin')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    const shortcuts = page.getByRole('navigation', { name: 'Shortcuts' })
    await expect(shortcuts.getByRole('link').first()).toHaveText('+ Add an event')
    for (const section of ['Events & DJs', 'Tickets & sales', 'Money', 'Website', 'People']) {
      await expect(page.getByText(section, { exact: true }).first()).toBeVisible()
    }
    await expect(shortcuts.getByRole('link', { name: '+ Add an event' })).toHaveAttribute(
      'href',
      '/admin/new-event',
    )
  })

  test('Home leads with the greeting, actions, what needs doing and what is coming up', async () => {
    const title = `E2E Home Draft ${Date.now()}`
    const id = await seedDraftTonight(title)

    await page.goto('/admin')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^(Morning|Afternoon|Evening)/)
    await expect(page.getByText(/^Next up:/)).toBeVisible()

    const actions = page.getByRole('region', { name: 'What do you want to do?' })
    await expect(actions.getByRole('link').first()).toContainText('Add an event')
    await expect(actions.getByRole('link', { name: /Open the door scanner/ })).toHaveAttribute('href', '/door')

    const needs = page.getByRole('region', { name: /Needs you/ })
    await expect(needs.getByText(`${title}`, { exact: false })).toBeVisible()

    const upcoming = page.getByRole('region', { name: 'Coming up' })
    const row = upcoming.getByRole('row', { name: new RegExp(title) })
    await expect(row).toContainText('E2E Hall')
    await expect(row).toContainText('No lineup yet')
    await expect(row).toContainText('Draft')

    await expect(page.getByTestId('home-month')).toContainText('Tickets sold')
    await expect(page.getByTestId('home-month')).toContainText('New newsletter signups')
    // As in the mockup, Payload's own dashboard cards don't repeat the menu under Home.
    await expect(page.locator('.modular-dashboard')).toBeHidden()
    // The site's fonts are loaded in the admin.
    await expect
      .poll(() => page.evaluate(() => document.fonts.check('40px "Rye"') || [...document.fonts].some((f) => /Rye/.test(f.family) && f.status === 'loaded')))
      .toBe(true)

    await row.getByRole('link', { name: title }).click()
    await page.waitForURL(new RegExp(`/admin/collections/events/${id}$`))
  })

  test('the homepage cards and Instagram link show in Site settings, and edits reach the site', async () => {
    await resetSiteSettings()
    const card = (i: number, field: string) => page.locator(`[name="categories.${i}.${field}"]`)
    try {
      await page.goto('/admin/globals/site-settings')
      for (const [i, title] of ['Underground Events', 'Summer Series', 'Guest DJs', 'Pop Ups'].entries()) {
        await expect(card(i, 'title')).toHaveValue(title)
      }
      await expect(card(0, 'subtitle')).toHaveValue('Intimate shows & takeovers')
      await expect(page.locator('[name="socials.instagram"]')).toHaveValue('https://www.instagram.com/thecirquewhis/')

      // The cards don't show icons, so there's no icon to pick.
      await expect(page.locator('#field-categories').getByText('Icon', { exact: true })).toHaveCount(0)

      // Swap the last card for a new one: adding a card must work without the hidden icon.
      await page.locator('#categories-row-3 .array-actions__button').click()
      await page.getByRole('button', { name: 'Remove', exact: true }).click()
      await expect(card(3, 'title')).toHaveCount(0)
      await page.locator('#field-categories .array-field__add-row').click()
      await card(3, 'title').fill('E2E New Card')
      await card(0, 'title').fill('E2E Secret Shows')
      await page.locator('[name="socials.instagram"]').fill('')
      await expect(page.locator('[name="newsletter.heading"]')).toHaveValue('Stay in the loop')
      await page.locator('[name="newsletter.heading"]').fill('')
      await page.locator('#action-save').click()
      await expect(page.getByText('Updated successfully.').first()).toBeVisible()

      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'E2E Secret Shows' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'E2E New Card' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Underground Events' })).toHaveCount(0)
      await expect(page.getByRole('heading', { name: 'Summer Series' })).toBeVisible()
      await expect(page.getByRole('link', { name: /on Instagram$/ })).toHaveCount(0)

      // The blank heading is gone from both signup forms, and the forms still work without it.
      for (const path of ['/', '/signup']) {
        await page.goto(path)
        await expect(page.getByRole('form', { name: 'Newsletter signup' })).toBeVisible()
        await expect(page.getByText('Stay in the loop')).toHaveCount(0)
        await expect(page.locator('h2:empty')).toHaveCount(0)
      }
    } finally {
      await resetSiteSettings()
    }
  })

  test("an event's tabs link its lineup, tickets and money, and the DJ shows the event", async () => {
    const stamp = Date.now()
    const dj = `E2E Linked DJ ${stamp}`
    const title = `E2E Linked Night ${stamp}`
    await seedLinkedEvent({ dj, title })

    await page.goto('/admin/collections/events')
    await page.getByRole('link', { name: title }).click()
    for (const tab of ['Event details', 'Lineup', 'Tickets', 'Photos & money']) {
      await expect(page.getByRole('button', { name: tab, exact: true })).toBeVisible()
    }
    await page.getByRole('button', { name: 'Lineup', exact: true }).click()
    await expect(page.getByText(dj)).toBeVisible()
    await page.getByRole('button', { name: 'Tickets', exact: true }).click()
    await expect(page.getByText('E2E Early bird')).toBeVisible()
    await page.getByRole('button', { name: 'Photos & money', exact: true }).click()
    await expect(page.getByText('E2E room hire')).toBeVisible()

    await page.goto('/admin/collections/djs')
    await page.getByRole('link', { name: dj }).click()
    await expect(page.getByText('Events they play')).toBeVisible()
    await expect(page.getByText(title)).toBeVisible()
  })

  test('the ticket tiers table reads clearly, fits without scrolling sideways, and opens a tier', async () => {
    const id = await seedTieredEvent(`E2E Tiered Night ${Date.now()}`)
    const original = page.viewportSize()!
    const tiers = page.locator('#field-ticketTiers')
    const row = (name: string) => tiers.getByRole('row').filter({ hasText: name })

    for (const width of [1280, 1080, 390]) {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(`/admin/collections/events/${id}`)
      await page.getByRole('button', { name: 'Tickets', exact: true }).click()
      await expect(row('E2E Early bird')).toContainText('$20.00')
      await expect(row('E2E Early bird')).toContainText('Active')
      await expect(row('E2E Final release')).toContainText('$42.50')
      await expect(row('E2E Final release')).toContainText('Hidden')
      const overflow = await tiers.locator('.table').evaluate((el) => el.scrollWidth - el.clientWidth)
      expect(overflow, `sideways scroll at ${width}px`).toBeLessThanOrEqual(0)
    }
    await page.setViewportSize(original)
    await expect(row('E2E Early bird').locator('.cell-maxPerBuyer')).toHaveText('2')
    await expect(row('E2E Final release').locator('.cell-maxPerBuyer')).toHaveText('No limit')

    // Clicking the name, not just the pencil, opens the tier to edit.
    const name = (await row('E2E Early bird').locator('.cell-name').boundingBox())!
    await page.mouse.click(name.x + 30, name.y + name.height / 2)
    await expect(page.getByRole('dialog').locator('#field-name')).toHaveValue('E2E Early bird')
  })

  test('ticket tiers are not in the menu, and are added from the event', async () => {
    const id = await seedTieredEvent(`E2E Add Tier Night ${Date.now()}`)
    await page.goto(`/admin/collections/events/${id}`)
    const menu = page.locator('aside.nav')
    await expect(menu.getByRole('link', { name: 'Promo codes', exact: true })).toHaveCount(1)
    await expect(menu.getByRole('link', { name: 'Ticket tiers', exact: true })).toHaveCount(0)

    await page.getByRole('button', { name: 'Tickets', exact: true }).click()
    const tiers = page.locator('#field-ticketTiers')
    await tiers.getByRole('button', { name: 'Add new' }).click()
    const drawer = page.getByRole('dialog')
    await drawer.locator('#field-name').fill('E2E Added tier')
    await drawer.locator('#field-price').fill('30')
    await drawer.locator('#field-capacity').fill('50')
    await drawer.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(tiers.getByRole('row').filter({ hasText: 'E2E Added tier' })).toContainText('$30.00')
  })

  test('lists show plain words and prices, not code', async () => {
    const stamp = Date.now()
    const dj = `E2E Plain DJ ${stamp}`
    const title = `E2E Plain Night ${stamp}`
    await seedLinkedEvent({ dj, title })
    const row = async (list: string, search: string) => {
      await page.goto(`/admin/collections/${list}?search=${encodeURIComponent(search)}`)
      const found = page.locator('tbody tr').filter({ hasText: search })
      await expect(found).toHaveCount(1)
      return found
    }
    await expect((await row('djs', dj)).locator('.cell-resident')).toHaveText('No')
    await expect((await row('events', title)).locator('.cell-venue')).toHaveText('No Venue')

    const code = `E2EPLAIN${stamp}`
    const made = await page.request.post('/api/promo-codes', { data: { code, discountType: 'percent', amount: 10, active: true } })
    const { doc } = await made.json()
    try {
      const promo = await row('promo-codes', code)
      await expect(promo.locator('.cell-amount')).toHaveText('10%')
      await expect(promo.locator('.cell-maxUses')).toHaveText('Unlimited')
      await expect(promo.locator('.cell-active')).toHaveText('Yes')
    } finally {
      await page.request.delete(`/api/promo-codes/${doc.id}`)
    }

    const shirt = `E2E Plain Tee ${stamp}`
    const merch = await (await page.request.post('/api/merch', { data: { name: shirt, price: 37.5, available: true } })).json()
    try {
      const item = await row('merch', shirt)
      await expect(item.locator('.cell-price')).toHaveText('$37.50')
      await expect(item.locator('.cell-available')).toHaveText('Yes')
    } finally {
      await page.request.delete(`/api/merch/${merch.doc.id}`)
    }

    await page.goto('/admin/collections/ledger-entries')
    await expect(page.locator('tbody tr').filter({ hasText: 'E2E room hire' }).first().locator('.cell-amount')).toHaveText('$400.00')
  })

  test('a venue lists its events under Events here, and an event picks its venue from the list', async () => {
    const stamp = Date.now()
    const venue = `E2E Admin Venue ${stamp}`
    const title = `E2E Venue Night ${stamp}`
    await seedVenueEvent({ venue, title })

    await page.goto('/admin/collections/venues')
    await page.getByRole('link', { name: venue }).click()
    await expect(page.getByText('Team notes', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('Events here', { exact: true }).first()).toBeVisible()
    await expect(page.getByText(title)).toBeVisible()

    await page.goto('/admin/collections/events')
    await page.getByRole('link', { name: title }).click()
    await expect(page.locator('#field-venue')).toContainText(venue)
  })

  test("a venue's Overview lists its nights and starts Add an event with it picked", async () => {
    const stamp = Date.now()
    const venue = `E2E Overview Venue ${stamp}`
    const title = `E2E Overview Venue Night ${stamp}`
    await seedVenueEvent({ venue, title })

    await page.goto('/admin/collections/venues')
    await page.getByRole('link', { name: venue }).click()
    await page.getByRole('link', { name: 'Overview', exact: true }).click()
    const overview = page.getByTestId('venue-overview')
    await expect(overview.getByTestId('venue-night')).toHaveCount(1)
    await expect(overview.getByRole('link', { name: title })).toHaveAttribute('href', /\/admin\/collections\/events\/\d+\/overview$/)

    await overview.getByRole('link', { name: '+ Add an event here' }).click()
    await expect(page.getByRole('heading', { name: 'Add an event' })).toBeVisible()
    await page.getByLabel(/What's it called/).fill(`E2E unsaved ${stamp}`)
    await page.getByLabel(/Doors open/).fill('2099-12-31T22:00')
    await page.getByRole('button', { name: 'Next: Lineup' }).click()
    await page.getByRole('button', { name: 'Next: Tickets' }).click()
    await page.getByRole('radio', { name: /Not on sale yet/ }).click()
    await page.getByRole('button', { name: 'Next: Check and publish' }).click()
    await expect(page.locator('.cirque-review')).toContainText(venue)
  })

  test('the event and DJ Overview tabs bring everything together', async () => {
    const stamp = Date.now()
    const dj = `E2E Overview DJ ${stamp}`
    const title = `E2E Overview Night ${stamp}`
    await seedLinkedEvent({ dj, title })

    await page.goto('/admin/collections/events')
    await page.getByRole('link', { name: title }).click()
    await page.getByRole('link', { name: 'Overview', exact: true }).click()
    const overview = page.getByTestId('event-overview')
    await expect(overview.getByTestId('event-stage')).toHaveText('On the website · on sale')
    await expect(overview.getByTestId('tier-row')).toContainText('E2E Early bird')
    await expect(overview.getByRole('link', { name: 'E2E room hire' })).toBeVisible()

    await overview.getByRole('link', { name: dj }).click()
    await page.getByRole('link', { name: 'Overview', exact: true }).click()
    await expect(page.getByTestId('dj-overview').getByRole('link', { name: title })).toBeVisible()
  })

  test('Add an event: pick a DJ, add a new DJ and venue, sell tickets, publish', async () => {
    const stamp = Date.now()
    const title = `E2E Wizard Night ${stamp}`
    const venue = `E2E Wizard Room ${stamp}`
    const known = `E2E Wizard Known DJ ${stamp}`
    const fresh = `E2E Wizard New DJ ${stamp}`
    await seedLinkedEvent({ dj: known, title: `E2E Wizard Seed ${stamp}` })

    await page.goto('/admin')
    await page.goto((await page.getByRole('navigation', { name: 'Shortcuts' }).getByRole('link', { name: '+ Add an event' }).getAttribute('href'))!)
    await expect(page.getByRole('heading', { name: 'Add an event' })).toBeVisible()

    await page.getByLabel(/What's it called/).fill(title)
    await page.getByLabel(/Doors open/).fill('2099-12-31T22:00')
    await page.getByRole('button', { name: '+ New venue' }).click()
    await page.getByLabel('Venue name').fill(venue)
    await page.getByRole('button', { name: 'Next: Lineup' }).click()

    await page.getByLabel('Find a DJ').fill(known)
    await page.getByRole('button', { name: `Add ${known}` }).click()
    await page.getByRole('button', { name: /They're new/ }).click()
    await page.getByLabel('DJ name').fill(fresh)
    await page.getByRole('button', { name: 'Add to lineup' }).click()
    await page.getByRole('button', { name: 'Next: Tickets' }).click()

    await page.getByLabel('Ticket', { exact: true }).fill('E2E Wizard tier')
    await page.getByLabel('Price (CAD)').fill('25')
    await page.getByLabel('How many').fill('100')
    await page.getByLabel('Limit per person (optional)').fill('1')
    await page.getByRole('button', { name: 'Next: Check and publish' }).click()
    await expect(page.getByText('E2E Wizard tier $25 (100, max 1 each)')).toBeVisible()
    await page.getByRole('button', { name: 'Put it on the website' }).click()

    await page.waitForURL(/\/admin\/collections\/events\/\d+\/overview/)
    const overview = page.getByTestId('event-overview')
    await expect(overview.getByTestId('event-stage')).toHaveText('On the website · on sale')
    await expect(overview.getByRole('link', { name: known })).toBeVisible()
    await expect(overview.getByRole('link', { name: fresh })).toBeVisible()
    await expect(overview.getByRole('link', { name: venue })).toBeVisible()
    await expect(overview.getByTestId('tier-row')).toContainText('E2E Wizard tier')

    await page.goto('/events')
    await expect(page.getByText(title)).toBeVisible()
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

  test('a receipt is closed to visitors as soon as it is uploaded, and shows on the entry', async ({ request }) => {
    const pdf = `e2e-receipt-${Date.now()}.pdf`
    await page.goto('/admin/collections/ledger-entries/create')
    const uploaded = page.waitForResponse((r) => r.url().endsWith('/api/media') && r.request().method() === 'POST')
    await page.getByLabel(/Add a receipt/).setInputFiles({ name: pdf, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') })
    const { doc } = await (await uploaded).json()
    // Not saved yet, but the address already refuses anyone who isn't logged in.
    expect((await request.get(doc.url)).status()).toBe(403)
    expect((await page.request.get(doc.url)).status()).toBe(200)

    await expect(page.locator('#field-receipt').getByText(pdf)).toBeVisible()
    await expect(page.getByLabel(/Add a receipt/)).toHaveCount(0)
    const res = await page.request.delete(`/api/media/${doc.id}`)
    expect(res.ok()).toBe(true)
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

  test('team members added in the admin show on the About page, in the order they are dragged into', async () => {
    const stamp = Date.now()
    const first = `E2E Ada ${stamp}`
    const second = `E2E Bo ${stamp}`
    for (const [name, role] of [[first, 'Founder'], [second, 'Door']]) {
      await page.goto('/admin/collections/team-members/create')
      await page.locator('#field-name').fill(name)
      await page.locator('#field-role').fill(role)
      await page.locator('#field-bio').fill('Made in the admin.')
      await page.locator('#field-instagram').fill('https://www.instagram.com/thecirquewhis/')
      await page.getByRole('button', { name: 'Save' }).click()
      await page.waitForURL(/\/admin\/collections\/team-members\/\d+/)
    }

    const added = page.getByTestId('team-member').filter({ hasText: String(stamp) })
    await page.goto('/about')
    await expect(page.getByRole('heading', { name: 'The team' })).toBeVisible()
    await expect(added.getByRole('heading')).toHaveText([first, second])
    await expect(added.first()).toContainText('Founder')
    await expect(page.getByRole('link', { name: `${first} on Instagram` })).toHaveAttribute(
      'href',
      'https://www.instagram.com/thecirquewhis/',
    )

    // Drag the second person above the first.
    await page.goto('/admin/collections/team-members')
    const handle = (name: string) => page.getByRole('row').filter({ hasText: name }).locator('.sort-row')
    const from = (await handle(second).boundingBox())!
    const to = (await handle(first).boundingBox())!
    const saved = page.waitForResponse((r) => r.url().includes('/api/reorder') && r.ok())
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await page.mouse.down()
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 - 4, { steps: 12 })
    await page.mouse.up()
    await saved

    await page.goto('/about')
    await expect(added.getByRole('heading')).toHaveText([second, first])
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
