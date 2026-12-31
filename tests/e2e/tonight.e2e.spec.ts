import { expect, test, type Page } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { login } from '../helpers/login'
import { cleanupContent, resetGettingHome, seedPlannedEvent } from '../helpers/seedContent'
import { switchFeatures } from '../helpers/seedTickets'
import { cleanupTestUser, seedTestUser, testUser } from '../helpers/seedUser'

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }

test.describe('The Tonight page', () => {
  let admin: Page
  let guest: Page
  let id: number | string
  const title = `E2E Tonight ${Date.now()}`
  const path = `/events/e2e-${title.toLowerCase().replace(/ /g, '-')}`

  test.beforeAll(async ({ browser }) => {
    await seedTestUser('superadmin')
    await switchFeatures(['tonight', 'runSheet'])
    // Started half an hour ago, with E2E Opener then E2E Closer.
    id = await seedPlannedEvent(title)
    admin = await (await browser.newContext(PHONE)).newPage()
    guest = await (await browser.newContext(PHONE)).newPage()
    await login({ page: admin, user: testUser })
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTestUser()
    await cleanupContent()
  })

  test('guests see who is on, and a late set moves on their phone too', async () => {
    await admin.goto(`/admin/collections/events/${id}/run-sheet`)
    await admin.getByRole('button', { name: 'Fill it in from the lineup' }).click()
    await expect(admin.getByText('Saved', { exact: true })).toBeVisible()
    await expect(admin.getByRole('heading', { name: 'What guests see' })).toBeVisible()

    // The address on the poster by the bar.
    await guest.goto('/tonight')
    await expect(guest).toHaveURL(path)
    const panel = guest.getByRole('region', { name: /^(Tonight|Today)$/ })
    await expect(panel.getByTestId('on-now')).toContainText('E2E Opener')
    await expect(panel.getByTestId('up-next')).toContainText('E2E Closer')
    await expect(panel.getByRole('link', { name: /^Call Whistler Taxi/ })).toHaveAttribute('href', 'tel:6049323333')
    await expect(panel).not.toContainText('Pay the DJs')
    await expect(panel).not.toContainText('Load in')
    await expectAccessible(guest, 'event page on the night')
    for (const width of [320, 390]) {
      await guest.setViewportSize({ width, height: 844 })
      expect(await guest.evaluate(() => document.documentElement.scrollWidth), `${width}px`).toBeLessThanOrEqual(width)
    }

    const before = await panel.getByTestId('up-next').textContent()
    await admin.getByRole('button', { name: 'On the night' }).click()
    await admin.getByRole('button', { name: '+15 min' }).click()
    await expect(admin.getByText('Saved', { exact: true })).toBeVisible()
    // Coming back to the page asks for the latest times, without a reload.
    await guest.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(panel.getByTestId('up-next')).not.toHaveText(before!)
  })

  test('the team can change the ways home', async () => {
    await admin.goto('/admin/globals/getting-home')
    const name = admin.locator('#field-rides__0__name')
    await expect(name).toHaveValue('Whistler Taxi')
    await name.fill('E2E Cabs')
    await admin.locator('#action-save').click()
    try {
      await expect(admin.getByText(/updated successfully/i).first()).toBeVisible()
      await guest.goto(path)
      await expect(guest.getByTestId('getting-home')).toContainText('E2E Cabs')
    } finally {
      await resetGettingHome()
    }
  })

  test('nothing shows while the feature is off', async () => {
    await switchFeatures(['runSheet'])
    try {
      await guest.goto(path)
      await expect(guest.getByRole('heading', { level: 1, name: title })).toBeVisible()
      await expect(guest.getByTestId('tonight')).toHaveCount(0)
      expect((await guest.goto('/tonight'))!.status()).toBe(404)
    } finally {
      await switchFeatures(['tonight', 'runSheet'])
    }
  })
})
