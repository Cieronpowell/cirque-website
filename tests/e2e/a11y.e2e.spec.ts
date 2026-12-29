import { expect, test } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { login } from '../helpers/login'
import { cleanupContent, e2ePastEvent, seedContent } from '../helpers/seedContent'
import { cleanupTickets, doorUser, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const PAGES = [
  '/',
  '/events',
  `/events/${TICKET_EVENT_SLUG}`,
  `/events/${e2ePastEvent.slug}`,
  '/djs',
  '/djs/e2e-tightrope',
  '/venues/e2e-glc',
  '/gallery',
  '/merch',
  '/about',
  '/signup',
  '/no-such-page',
  '/door',
]
const PHONE = { width: 390, height: 844 }

test.describe('Accessibility', () => {
  let eventId: number | string

  test.beforeAll(async () => {
    await seedContent()
    eventId = (await seedTicketedEvent()).id
    await seedTestUser()
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
    await cleanupContent()
    await cleanupTestUser()
  })

  for (const [size, viewport] of [['phone', PHONE], ['desktop', { width: 1280, height: 900 }]] as const) {
    test(`public pages pass the automatic checks on a ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      for (const path of PAGES) {
        await page.goto(path)
        await expectAccessible(page, `${path} (${size})`)
      }
    })
  }

  test('nothing runs off the side at 320px, the width of a page zoomed to 400%', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    for (const path of PAGES) {
      await page.goto(path)
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320)
    }
  })

  test('the ticket form passes the checks at every step', async ({ page }) => {
    await page.goto(`/events/${TICKET_EVENT_SLUG}`)
    const form = page.getByRole('form', { name: 'Buy tickets' })
    await form.getByLabel('How many Early bird tickets').selectOption('1')
    await form.getByLabel('Name').fill('A11y Fan')
    await form.getByLabel(/^Email/).fill('e2e-a11y@example.com')
    await form.getByLabel(/promo code/i).fill('NOTACODE')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: /continue to payment/i }).click()
    await expect(form.getByLabel(/promo code/i)).toHaveAttribute('aria-invalid', 'true')
    await expectAccessible(page, 'ticket form with an error')

    await form.getByLabel(/promo code/i).fill('')
    await form.getByRole('button', { name: /continue to payment/i }).click()
    const pay = page.getByRole('region', { name: 'Pay for tickets' })
    await expect(pay).toBeVisible()
    await expectAccessible(page, 'payment step')
    await pay.getByLabel(/card number/i).fill('4111 1111 1111 1111')
    await pay.getByRole('button', { name: /^Pay/ }).click()
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByRole('img', { name: 'QR code for ticket 1' })).toBeVisible()
    await expectAccessible(page, 'order page')
  })

  test('the phone menu works by keyboard and holds the page behind it', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.goto('/events')
    const button = page.locator('header summary')
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('navigation', { name: 'Mobile' })).toBeVisible()
    await expect(page.locator('#main')).toHaveAttribute('inert', '')
    await expectAccessible(page, 'open menu')
    await page.keyboard.press('Escape')
    await expect(button).toBeFocused()
    await expect(page.locator('#main')).not.toHaveAttribute('inert', '')
  })

  test('the ticker links work by mouse and by keyboard', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const links = page.getByRole('region', { name: 'News from the Cirque' }).getByRole('link')
    // Tabbing to a link brings it into view, wherever the band had scrolled to.
    await links.last().evaluate((el) => {
      const before = el.closest('ul')!.parentElement!.previousElementSibling!.querySelectorAll('a')
      before[before.length - 1].focus()
    })
    for (let i = 0; i < (await links.count()); i++) {
      await page.keyboard.press('Tab')
      await expect(links.nth(i)).toBeFocused()
      await expect(links.nth(i)).toBeInViewport({ ratio: 0.9 })
    }
    // Moving on sets it going again, from the start of the band.
    await page.keyboard.press('Tab')
    await expect(page.locator('.animate-ticker')).not.toHaveCSS('animation-name', 'none')
    expect(await page.locator('.animate-ticker').evaluate((el) => el.parentElement!.scrollLeft)).toBe(0)

    // The band waits under the mouse, so a link can be clicked. (hover() would wait for it to stop first.)
    const band = (await page.locator('.animate-ticker').locator('..').boundingBox())!
    await page.mouse.move(band.x + band.width / 2, band.y + band.height / 2)
    await expect(page.locator('.animate-ticker')).toHaveCSS('animation-play-state', 'paused')
    const target = await page.locator('.animate-ticker').evaluate((el) => {
      const onScreen = [...el.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href')!, box: a.getBoundingClientRect() }))
      const { href, box } = onScreen.find(({ box }) => box.right > 30 && box.left < innerWidth - 80)!
      return { href, x: (Math.max(box.left, 0) + Math.min(box.right, innerWidth - 50)) / 2, y: box.top + box.height / 2 }
    })
    await page.mouse.click(target.x, target.y)
    await expect(page).toHaveURL(target.href)
  })

  test('Pause motion stops the ticker and stays off on the next page', async ({ page }) => {
    await page.goto('/')
    const ticker = page.locator('.animate-ticker')
    await expect(ticker).not.toHaveCSS('animation-name', 'none')
    await page.getByRole('region', { name: 'News from the Cirque' }).getByRole('button', { name: 'Pause motion' }).click()
    await expect(ticker).toHaveCSS('animation-name', 'none')
    await page.goto('/about')
    await expect(page.getByRole('button', { name: 'Play motion' })).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'paused')
  })

  test('the door scanner passes the checks once logged in', async ({ page }) => {
    await switchFeatures(['doorLookup', 'guestList'])
    await page.goto('/door')
    await page.getByLabel('Email').fill(doorUser.email)
    await page.getByLabel('Password').fill(doorUser.password)
    await page.getByRole('button', { name: 'Log in' }).click()
    await page.getByLabel('Ticket code').fill('ZZZZZZZZZZZZZZZZZZZZ')
    await page.getByRole('button', { name: 'Check' }).click()
    await expect(page.getByTestId('scan-result')).toBeVisible()
    await expectAccessible(page, 'door scanner result')
    await page.getByRole('button', { name: 'Next' }).click()
    await page.getByRole('searchbox').fill('nobody')
    await page.getByRole('button', { name: 'Find', exact: true }).click()
    await expect(page.getByText(/No tickets or guests found/)).toBeVisible()
    await expectAccessible(page, 'door scanner')
  })

  // Payload's own forms and tables have problems of their own that we can't fix here, so these
  // checks cover the parts of the admin that are ours.
  test("The Cirque's own admin screens pass the checks", async ({ page }) => {
    await login({ page, user: testUser })
    for (const [path, within] of [
      ['/admin', '.cirque-home'],
      ['/admin', '.cirque-quicknav'],
      ['/admin/accounting', 'main'],
      [`/admin/collections/events/${eventId}/overview`, '.cirque-overview'],
    ]) {
      await page.goto(path)
      await expectAccessible(page, `${path} ${within}`, { within })
    }
    await expect(page).toHaveTitle(/The Cirque/)

    await page.goto('/admin/new-event')
    await expect(page).toHaveTitle('Add an event · The Cirque')
    const next = page.getByRole('button', { name: /^Next/ })
    await next.click()
    await expectAccessible(page, 'Add an event with errors', '.cirque-wizard-page')
    await page.getByLabel(/What's it called/).fill('A11y Night')
    await page.getByLabel(/Doors open/).fill('2027-01-10T22:00')
    for (const step of ['Lineup', 'Tickets', 'Check and publish']) {
      if (step === 'Check and publish') await page.getByRole('radio', { name: /Not on sale yet/ }).click()
      await next.click()
      await expect(page.getByRole('region', { name: step })).toBeFocused()
      await expectAccessible(page, `Add an event: ${step}`, '.cirque-wizard-page')
    }
  })
})
