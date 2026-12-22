import { expect, test } from '@playwright/test'

import { cleanupContent, e2eDJs, e2eEvents, e2ePastEvent, e2ePhoto, e2eVenues, findSubscriber, seedContent } from '../helpers/seedContent'

test.describe('Public site', () => {
  test.beforeAll(async () => {
    await seedContent()
  })
  test.afterAll(async () => {
    await cleanupContent()
  })

  test('homepage shows the brand, category cards and upcoming events', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/The Cirque Whistler/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('The Cirque')
    for (const name of ['Underground Events', 'Summer Series', 'Guest DJs', 'Pop Ups']) {
      await expect(page.getByRole('heading', { level: 2, name, exact: true })).toBeVisible()
    }
    // The old "Music ✶ Events ✶ Promotions ✶ Whistler" strip is gone.
    await expect(page.getByText(/Promotions\s*✶/)).toHaveCount(0)
    const cards = page.getByTestId('event-card')
    await expect(cards).toHaveCount(3)
    await expect(page.getByText('E2E Secret Draft')).toHaveCount(0)
  })

  test('homepage scrolls upcoming shows in the red band and shows the residents', async ({ page }) => {
    await page.goto('/')
    const band = page.getByRole('region', { name: 'News from the Cirque' })
    await expect(band).toContainText('Sign up for presale')
    await expect(band).toContainText(e2eEvents[0].title)
    const residents = page.getByRole('heading', { level: 2, name: 'Residents' }).locator('xpath=ancestor::section[1]')
    await expect(residents.getByRole('link', { name: /E2E Tightrope/ })).toBeVisible()
    await expect(residents.getByText('E2E Zz Juggler')).toHaveCount(0)
  })

  test('homepage on a phone: sign, categories and the next show fit the screen width', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('main navigation reaches every section', async ({ page }) => {
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Main' })
    for (const [label, path, heading] of [
      ['Events', '/events', 'Events'],
      ['About', '/about', 'About the Cirque|About'],
      ['DJs', '/djs', 'DJs'],
      ['Gallery', '/gallery', 'Gallery'],
      ['Merch', '/merch', 'Merch'],
    ] as const) {
      await nav.getByRole('link', { name: label }).click()
      await expect(page).toHaveURL(path)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(new RegExp(heading, 'i'))
    }
  })

  test('sign up is not in the nav bar but is still in the footer', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /sign up/i })).toHaveCount(0)
    await page.getByRole('contentinfo').getByRole('link', { name: 'Sign up', exact: true }).click()
    await expect(page).toHaveURL('/signup')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/sign up/i)
  })

  test('events page filters by category', async ({ page }) => {
    await page.goto('/events')
    await page.getByRole('navigation', { name: 'Filter events' }).getByRole('link', { name: 'Summer Series' }).click()
    await expect(page).toHaveURL(/category=festival/)
    await expect(page.getByText('E2E Festival')).toBeVisible()
    await expect(page.getByText('E2E Club Night')).toHaveCount(0)
  })

  test('events page lists shows as ticket stubs under month headings, with a sign-up prompt', async ({ page }) => {
    await page.goto('/events')
    const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', month: 'long', year: 'numeric' }).format(
      new Date(e2eEvents[0].date),
    )
    const group = page.getByRole('region', { name: month })
    // The year only shows when it isn't this year in Whistler.
    const sameYear = month.endsWith(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Vancouver', year: 'numeric' }))
    await expect(group.getByRole('heading', { level: 3 })).toHaveText(sameYear ? month.split(' ')[0] : month)
    await expect(group.getByTestId('event-card').filter({ hasText: e2eEvents[0].title })).toBeVisible()
    await expect(page.getByText('Never miss a show')).toBeVisible()
  })

  test('event page shows details, lineup and ticket link', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('event-card').filter({ hasText: e2eEvents[0].title }).click()
    await expect(page).toHaveURL(`/events/${e2eEvents[0].slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e2eEvents[0].title)
    await expect(page.getByText('DJ Ringmaster')).toBeVisible()
    await expect(page.getByRole('link', { name: /get tickets/i })).toHaveAttribute('href', 'https://example.com/tickets')
  })

  test('DJs page lists every DJ, residents first, with genres and a resident badge', async ({ page }) => {
    await page.goto('/djs')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/DJs/)
    const cards = page.getByTestId('dj-card').filter({ hasText: 'E2E' })
    await expect(cards).toHaveCount(2)
    await expect(cards.first()).toContainText(e2eDJs[0].name)
    await expect(cards.first()).toContainText('Resident')
    await expect(cards.first()).toContainText('House · Disco')
    await expect(cards.nth(1)).toContainText(e2eDJs[1].name)
  })

  test('DJ profile shows bio, links and the events they play', async ({ page }) => {
    await page.goto('/djs')
    await page.getByTestId('dj-card').filter({ hasText: e2eDJs[0].name }).click()
    await expect(page).toHaveURL(`/djs/${e2eDJs[0].slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e2eDJs[0].name)
    await expect(page.getByText(e2eDJs[0].shortBio!)).toBeVisible()
    await expect(page.getByText('House ✶ Disco · Whistler, BC')).toBeVisible()
    await expect(page.getByRole('link', { name: `${e2eDJs[0].name} on SoundCloud` })).toHaveAttribute(
      'href',
      e2eDJs[0].links!.soundcloud,
    )
    const gigs = page.getByRole('region', { name: `Catch ${e2eDJs[0].name} at` }).getByTestId('event-card')
    await expect(gigs).toHaveCount(1)
    await gigs.click()
    await expect(page).toHaveURL(`/events/${e2eEvents[0].slug}`)
  })

  test('DJ profile lists previous events separately and shows photos tagged with them', async ({ page }) => {
    await page.goto(`/djs/${e2eDJs[0].slug}`)
    const previous = page.getByRole('region', { name: 'Previous events' })
    await expect(previous.getByTestId('event-card')).toHaveCount(1)
    await expect(previous).toContainText(e2ePastEvent.title)
    await expect(page.getByRole('region', { name: `Catch ${e2eDJs[0].name} at` })).not.toContainText(e2ePastEvent.title)

    const photos = page.getByRole('region', { name: 'Photos' })
    await expect(photos).toContainText('25 photos')
    await expect(photos.getByTestId('dj-photo')).toHaveCount(24)
    // Newest first: the gallery photo leads page 1, with its caption and its event underneath.
    await expect(photos.getByTestId('dj-photo').first().getByAltText(e2ePhoto.alt)).toBeVisible()
    await expect(photos.getByRole('link', { name: `Open photo: ${e2ePhoto.caption}` })).toBeVisible()
    await expect(photos.getByText(e2ePhoto.caption, { exact: true })).toBeVisible()

    const pages = photos.getByRole('navigation', { name: 'Photo pages' })
    await expect(pages).toContainText('Page 1 of 2')
    await pages.getByRole('link', { name: 'Older' }).click()
    await expect(page).toHaveURL(/\?photos=2#photos$/)
    await expect(pages).toContainText('Page 2 of 2')
    await expect(photos.getByTestId('dj-photo')).toHaveCount(1)
    await pages.getByRole('link', { name: 'Newer' }).click()
    await expect(pages).toContainText('Page 1 of 2')

    await photos.getByRole('link', { name: e2ePastEvent.title }).click()
    await expect(page).toHaveURL(`/events/${e2ePastEvent.slug}`)
  })

  test('an out-of-range photo page shows the last page instead of an empty grid', async ({ page }) => {
    await page.goto(`/djs/${e2eDJs[0].slug}?photos=99`)
    await expect(page.getByRole('navigation', { name: 'Photo pages' })).toContainText('Page 2 of 2')
  })

  test('Gallery page lists event galleries that link back to their event photos', async ({ page }) => {
    await page.goto('/gallery')
    const card = page.getByTestId('gallery-card').filter({ hasText: e2ePastEvent.title })
    await expect(card).toHaveCount(1)
    await expect(card).toContainText('1 photo')
    // Upcoming events have empty galleries, which stay hidden.
    await expect(page.getByTestId('gallery-card').filter({ hasText: e2eEvents[0].title })).toHaveCount(0)
    await card.click()
    await expect(page).toHaveURL(`/events/${e2ePastEvent.slug}#gallery`)
    const photos = page.getByRole('region', { name: 'Photos' })
    await expect(photos.getByAltText(e2ePhoto.alt)).toBeVisible()
    await expect(photos).toContainText(e2ePhoto.caption)
  })

  test('an event with no photos yet has no Photos section', async ({ page }) => {
    await page.goto(`/events/${e2eEvents[0].slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e2eEvents[0].title)
    await expect(page.getByRole('region', { name: 'Photos' })).toHaveCount(0)
  })

  test('a DJ with no past shows or photos has neither section', async ({ page }) => {
    await page.goto(`/djs/${e2eDJs[1].slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e2eDJs[1].name)
    await expect(page.getByRole('region', { name: 'Previous events' })).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Photos' })).toHaveCount(0)
  })

  test('event lineup links to DJ profiles', async ({ page }) => {
    await page.goto(`/events/${e2eEvents[0].slug}`)
    const lineup = page.getByRole('region', { name: 'Lineup' })
    await expect(lineup.getByText('DJ Ringmaster')).toBeVisible()
    await lineup.getByRole('link', { name: new RegExp(e2eDJs[0].name) }).click()
    await expect(page).toHaveURL(`/djs/${e2eDJs[0].slug}`)
  })

  test('event cards and the event page show the venue, which links to its own page', async ({ page }) => {
    const venue = e2eVenues[0]
    await page.goto('/events')
    await expect(page.getByTestId('event-card').filter({ hasText: e2eEvents[0].title })).toContainText(`Underground · ${venue.name}`)

    await page.goto(`/events/${e2eEvents[0].slug}`)
    const details = page.getByTestId('venue-details')
    await expect(details).toContainText(venue.address!)
    await expect(details.getByRole('link', { name: /get directions/i })).toHaveAttribute('href', /google\.com\/maps/)
    await details.getByRole('link', { name: venue.name }).click()
    await expect(page).toHaveURL(`/venues/${venue.slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(venue.name)
  })

  test('venue page lists what is on there and what was, and never shows team notes', async ({ page }) => {
    const venue = e2eVenues[0]
    await page.goto(`/venues/${venue.slug}`)
    await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible()
    await expect(page.getByTestId('event-card').filter({ hasText: e2eEvents[0].title })).toBeVisible()
    const previous = page.locator('section', { has: page.getByRole('heading', { name: 'Previous events' }) })
    await expect(previous.getByTestId('event-card').filter({ hasText: e2ePastEvent.title })).toBeVisible()
    // Other venues' events and drafts stay off.
    await expect(page.getByText(e2eEvents[2].title)).toHaveCount(0)
    await expect(page.getByText(venue.teamNotes!.contact)).toHaveCount(0)
  })

  test('an event without a venue has no venue box', async ({ page }) => {
    await page.goto(`/events/${e2eEvents[1].slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e2eEvents[1].title)
    await expect(page.getByTestId('venue-details')).toHaveCount(0)
  })

  test('unknown venues are a 404', async ({ page }) => {
    const res = await page.goto('/venues/e2e-nowhere')
    expect(res?.status()).toBe(404)
  })

  test('unknown DJs are a 404', async ({ page }) => {
    const res = await page.goto('/djs/e2e-nobody')
    expect(res?.status()).toBe(404)
  })

  test('draft events are not reachable', async ({ page }) => {
    const res = await page.goto('/events/e2e-secret-draft')
    expect(res?.status()).toBe(404)
  })

  test('newsletter signup on the homepage stores the email', async ({ page }) => {
    const email = `e2e-${Date.now()}@example.com`
    await page.goto('/')
    const form = page.getByRole('form', { name: 'Newsletter signup' })
    await form.getByPlaceholder('YOUR EMAIL').fill(email)
    await form.getByRole('button', { name: 'Subscribe' }).click()
    await expect(form.getByRole('status')).toContainText("You're in")
    expect(await findSubscriber(email)).toMatchObject({ email, source: 'homepage' })

    // Signing up again looks the same, so the form doesn't reveal who is on the list.
    await page.reload()
    await form.getByPlaceholder('YOUR EMAIL').fill(email)
    await form.getByRole('button', { name: 'Subscribe' }).click()
    await expect(form.getByRole('status')).toContainText("You're in")
  })

  test('signup page stores name and source', async ({ page }) => {
    const email = `e2e-page-${Date.now()}@example.com`
    await page.goto('/signup')
    await page.getByPlaceholder('YOUR NAME').fill('Jo Juggler')
    await page.getByPlaceholder('YOUR EMAIL').fill(email)
    await page.getByRole('button', { name: 'Subscribe' }).click()
    await expect(page.getByRole('status')).toContainText("You're in")
    expect(await findSubscriber(email)).toMatchObject({ name: 'Jo Juggler', source: 'signup-page' })
  })

  test('unknown pages show the custom 404', async ({ page }) => {
    const res = await page.goto('/no-such-page')
    expect(res?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found')
    await page.getByRole('link', { name: 'See upcoming shows' }).click()
    await expect(page).toHaveURL('/events')
  })

  test('mobile menu opens and navigates', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.getByText('Menu', { exact: true }).click()
    const menu = page.getByRole('navigation', { name: 'Mobile' })
    // The open menu covers the whole screen below the top bar, not just the bar itself.
    const onTop = await page.evaluate(() => !!document.elementFromPoint(195, 700)?.closest('nav[aria-label="Mobile"]'))
    expect(onTop).toBe(true)
    await menu.getByRole('link', { name: 'Merch' }).click()
    await expect(page).toHaveURL('/merch')
    // The menu closes itself after navigating.
    await expect(menu).toBeHidden()
    await expect(page.getByText('Menu', { exact: true })).toBeVisible()
  })

  test('phone top bar keeps tickets one tap away while scrolling', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/about')
    await page.mouse.wheel(0, 1500)
    const tickets = page.getByRole('link', { name: 'Tickets', exact: true })
    await expect(tickets).toBeInViewport()
    await tickets.click()
    await expect(page).toHaveURL('/events')
  })

  test('event page on a phone: flyer, date stub, external tickets in the bottom bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/events/${e2eEvents[0].slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e2eEvents[0].title)
    await expect(page.getByText(`Underground · ${e2eVenues[0].name}`)).toBeVisible()
    const info = page.getByTestId('event-info')
    await expect(info).toContainText('When')
    await expect(info).toContainText(`${e2eVenues[0].name} • ${e2eVenues[0].city}`)
    const bar = page.getByTestId('buy-bar')
    await expect(bar).toBeInViewport()
    await expect(bar.getByRole('link', { name: /Get tickets/ })).toHaveAttribute('href', 'https://example.com/tickets')
    // The fixed bar never sits over the end of the page.
    const footerPad = await page.locator('footer').evaluate((f) => parseFloat(getComputedStyle(f).paddingBottom))
    expect(footerPad).toBeGreaterThanOrEqual(90)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('past events have no buy bar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`/events/${e2ePastEvent.slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(e2ePastEvent.title)
    await expect(page.getByTestId('buy-bar')).toHaveCount(0)
  })

  test('DJ pages fit a phone screen, two prints per row on the list', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/djs')
    const cards = page.getByTestId('dj-card').filter({ hasText: 'E2E' })
    const [a, b] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()])
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(20)
    for (const path of ['/djs', `/djs/${e2eDJs[0].slug}`]) {
      await page.goto(path)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, path).toBeLessThanOrEqual(0)
    }
    await expect(page.getByText('Resident DJ')).toBeVisible()
  })
})

test.describe('Brand name', () => {
  for (const width of [320, 360, 390, 768, 1024, 1280]) {
    test(`"The Cirque" fits on one line in the header at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/events')
      const header = page.getByRole('banner')
      const name = header.getByRole('link', { name: 'The Cirque', exact: true }).filter({ visible: true })
      const box = (await name.boundingBox())!
      expect(box.height).toBeLessThan(45)
      // Clear of the link after it, which still fits on the screen.
      const next = header.getByRole('link', { name: width < 768 ? 'Tickets' : 'DJs', exact: true }).filter({ visible: true }).first()
      expect((await next.boundingBox())!.x).toBeGreaterThanOrEqual(box.x + box.width + 8)
      const last = width < 768 ? header.locator('summary') : header.getByRole('link', { name: 'Merch' }).filter({ visible: true })
      const end = (await last.boundingBox())!
      expect(end.x + end.width).toBeLessThanOrEqual(width)
    })
  }

  test('titles, footer and social links use it', async ({ page }) => {
    await page.goto('/djs')
    await expect(page).toHaveTitle('DJs · The Cirque Whistler')
    await expect(page.getByRole('contentinfo')).toContainText('The Cirque Whistler')
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'The Cirque on Instagram' })).toBeVisible()
  })
})
