import { expect, test, type Page } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'
import { login } from '../helpers/login'
import { switchFeatures } from '../helpers/seedTickets'

const user = { email: 'e2e-contacts-admin@example.com', password: 'e2e-contacts-pass-1' }
const VENUE = 'E2E Contacts Hall'

const cleanup = async () => {
  const payload = await getPayload({ config })
  await switchFeatures([])
  await payload.delete({ collection: 'contacts', where: { name: { like: 'E2E' } } })
  await payload.delete({ collection: 'venues', where: { name: { equals: VENUE } } })
  await payload.delete({ collection: 'users', where: { email: { equals: user.email } } })
}

test.describe('Contacts book', () => {
  let page: Page
  let venueId: number

  test.beforeAll(async ({ browser }) => {
    await cleanup()
    const payload = await getPayload({ config })
    await payload.create({ collection: 'users', data: { ...user, role: 'admin' } })
    const venue = await payload.create({
      collection: 'venues',
      data: { name: VENUE, slug: 'e2e-contacts-hall' },
    })
    venueId = venue.id
    await payload.create({
      collection: 'contacts',
      data: { name: 'E2E Big Rig Lighting', kind: 'supplier', phone: '604-555-0142', email: 'e2e-hire@example.com' },
    })
    page = await (await browser.newContext()).newPage()
    await login({ page, user })
  })
  test.afterAll(cleanup)

  test('is nowhere in the admin while the feature is off', async () => {
    await switchFeatures([])
    await page.goto('/admin')
    await expect(page.locator('a[href="/admin/collections/subscribers"]').first()).toBeAttached()
    await expect(page.locator('a[href="/admin/collections/contacts"]')).toHaveCount(0)
    await page.goto(`/admin/collections/venues/${venueId}/overview`)
    await expect(page.getByTestId('venue-overview')).toBeVisible()
    await expect(page.getByTestId('contacts-card')).toHaveCount(0)
    await page.goto(`/admin/collections/venues/${venueId}`)
    await expect(page.locator('#field-name')).toHaveValue(VENUE)
    await expect(page.locator('#field-contacts')).toHaveCount(0)
  })

  test('adds a contact from a venue, and links both ways', async () => {
    await switchFeatures(['contacts'])
    await page.goto(`/admin/collections/venues/${venueId}/overview`)
    await page.getByTestId('contacts-card').getByRole('link', { name: '+ Add a contact' }).click()
    await expect(page).toHaveURL(new RegExp(`/contacts/create\\?venue=${venueId}$`))
    await expect(page.locator('#field-venues')).toContainText(VENUE)
    await page.locator('#field-name').fill('E2E Sam Bookings')
    await page.locator('#field-role').fill('Bar manager')
    await page.locator('#field-phone').fill('604-555-0100')
    await page.locator('#action-save').click()
    await page.waitForURL(/\/admin\/collections\/contacts\/\d+/)

    await page.reload()
    const summary = page.getByTestId('contact-summary')
    await expect(summary.getByRole('link', { name: 'Call 604-555-0100' })).toHaveAttribute('href', 'tel:6045550100')
    await expect(page.locator('#field-kind')).toContainText('Venue')

    await summary.getByRole('link', { name: VENUE }).click()
    const card = page.getByTestId('contacts-card')
    await expect(card.getByRole('link', { name: 'E2E Sam Bookings' })).toBeVisible()
    await expect(card).toContainText('Bar manager')

    await page.goto(`/admin/collections/venues/${venueId}`)
    await expect(page.locator('#field-contacts')).toContainText('E2E Sam Bookings')
  })

  test('opens from the menu, filters by type and finds someone by phone', async () => {
    await switchFeatures(['contacts'])
    await page.goto('/admin')
    await page.goto((await page.locator('a[href="/admin/collections/contacts"]').first().getAttribute('href'))!)
    const row = (name: string) => page.getByRole('row').filter({ hasText: name })
    await expect(row('E2E Sam Bookings').getByRole('link', { name: VENUE })).toHaveAttribute(
      'href',
      `/admin/collections/venues/${venueId}/overview`,
    )
    await expect(row('E2E Big Rig Lighting').getByRole('link', { name: '604-555-0142' })).toHaveAttribute('href', 'tel:6045550142')

    await page.getByRole('navigation', { name: 'Contact types' }).getByRole('link', { name: 'Suppliers' }).click()
    await expect(row('E2E Sam Bookings')).toHaveCount(0)
    await expect(row('E2E Big Rig Lighting')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Suppliers' })).toHaveAttribute('aria-current', 'true')

    await page.goto('/admin/collections/contacts?search=555-0100')
    await expect(row('E2E Sam Bookings')).toBeVisible()
    await expect(row('E2E Big Rig Lighting')).toHaveCount(0)
  })

  test('shows names and numbers side by side on a phone', async () => {
    await switchFeatures(['contacts'])
    const original = page.viewportSize()!
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin/collections/contacts')
    const phone = page.getByRole('link', { name: '604-555-0142' })
    await expect(phone).toBeVisible()
    const box = (await phone.boundingBox())!
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    await page.setViewportSize(original)
  })
})
