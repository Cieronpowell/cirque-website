import { expect, test } from '@playwright/test'

import { expectAccessible } from '../helpers/axe'
import { holdTickets } from '../helpers/journeys'
import { cleanupTickets, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../helpers/seedTickets'

const eventPage = `/events/${TICKET_EVENT_SLUG}`
const file = `${eventPage}/calendar`

test.describe('Add to calendar', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
  })

  test('is nowhere while the feature is off', async ({ page, request }) => {
    await switchFeatures([])
    await page.goto(eventPage)
    await expect(page.getByTestId('event-info')).toBeVisible()
    await expect(page.getByTestId('add-to-calendar')).toHaveCount(0)
    expect((await request.get(file)).status()).toBe(404)
  })

  test('is on the event and the tickets page, and opens a calendar file', async ({ page, request }) => {
    await switchFeatures(['addToCalendar'])
    await page.setViewportSize({ width: 390, height: 844 })
    await page.setExtraHTTPHeaders({ 'cf-connecting-ip': `10.9.8.${1 + Math.floor(Math.random() * 250)}` })
    await page.goto(eventPage)
    const links = page.getByRole('group', { name: 'Add to calendar' })
    await expect(links.getByRole('link', { name: 'Apple or Outlook' })).toHaveAttribute('href', new RegExp(`${file}$`))
    await expect(links.getByRole('link', { name: 'Google' })).toHaveAttribute('href', /calendar\.google\.com.*E2E\+Ticketed\+Night/)
    await expectAccessible(page, 'event page with calendar links')

    const res = await request.get(file)
    expect(res.headers()['content-type']).toContain('text/calendar')
    const body = await res.text()
    expect(body).toMatch(/^BEGIN:VCALENDAR\r\n/)
    expect(body).toContain('SUMMARY:E2E Ticketed Night')
    expect(body).toContain('LOCATION:E2E Ticket Venue')
    expect((await request.get('/events/no-such-night/calendar')).status()).toBe(404)

    const { pay } = await holdTickets(page, { quantity: 1, email: `e2e-calendar-${Date.now()}@example.com` })
    await pay.getByLabel(/card number/i).fill('4111 1111 1111 1111')
    await pay.getByRole('button', { name: /^Pay \$/ }).click()
    await page.waitForURL(/\/tickets\/order\//)
    await expect(links.getByRole('link', { name: 'Apple or Outlook' })).toBeVisible()
    await expectAccessible(page, 'tickets page with calendar links')
  })
})
