import { expect, test } from '@playwright/test'

import { cronToken } from '../../../src/lib/cronAuth'
import { wallTimeToIso } from '../../../src/lib/format'
import { holdTickets } from '../../helpers/journeys'
import { cleanupTickets, moveEvent, seedTicketedEvent, switchFeatures } from '../../helpers/seedTickets'
import { cards, emailsTo, payWith, visitor } from '../../helpers/standIn/browser'

const whistlerDay = (days: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', dateStyle: 'short' }).format(new Date(Date.now() + days * 86_400_000))

test.describe('The day-before email', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
    await moveEvent(wallTimeToIso(`${whistlerDay(3)}T22:00`))
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
  })

  test('arrives once at noon the day before, with the doors, venue and tickets', async ({ page, request }) => {
    const email = `e2e-day-before-${Date.now()}@example.com`
    await visitor(page)
    const { pay } = await holdTickets(page, { quantity: 2, email })
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    const codes = await page.getByTestId('ticket').locator('.font-mono').allTextContents()

    const authorization = `Cron ${await cronToken(process.env.PAYLOAD_SECRET!)}`
    const runAt = async (hour: string) => {
      const res = await request.post('/api/cron/day-before', {
        headers: { authorization, 'x-test-now': wallTimeToIso(`${whistlerDay(2)}T${hour}`) },
      })
      expect(res.status()).toBe(200)
    }
    const reminders = async () => (await emailsTo(email)).filter((e) => e.subject.startsWith('Tomorrow:'))

    await switchFeatures([])
    await runAt('12:00')
    expect(await reminders()).toHaveLength(0)

    await switchFeatures(['dayBeforeEmail'])
    await runAt('11:00')
    expect(await reminders()).toHaveLength(0)
    await runAt('12:00')
    await runAt('13:00')
    const sent = await reminders()
    expect(sent.map((e) => e.subject)).toEqual(['Tomorrow: E2E Ticketed Night, doors 10 PM'])

    await page.route('**/e2e-inbox', (route) => route.fulfill({ contentType: 'text/html', body: sent[0].html }))
    await page.goto('/e2e-inbox')
    await expect(page.getByText('Doors 10 PM')).toBeVisible()
    await expect(page.getByText('E2E Ticket Venue')).toBeVisible()
    for (const code of codes) await expect(page.getByText(code)).toBeVisible()
    await page.getByRole('link', { name: 'open your tickets online' }).click()
    await expect(page.getByTestId('ticket')).toHaveCount(2)
  })
})
