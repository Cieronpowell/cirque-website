import { expect, test } from '@playwright/test'

import { doorLogin, holdTickets, refundInAdmin, scan } from '../../helpers/journeys'
import { findOrder } from '../../helpers/orders'
import { cleanupTickets, seedTicketedEvent } from '../../helpers/seedTickets'
import { cleanupTestUser, seedTestUser } from '../../helpers/seedUser'
import { cards, payWith, visitor } from '../../helpers/standIn/browser'

test.describe('A refunded order at the door', () => {
  test.beforeAll(async () => {
    await seedTicketedEvent()
    await seedTestUser()
  })
  test.afterAll(async () => {
    await cleanupTickets()
    await cleanupTestUser()
  })

  test('its tickets stop working, and other tickets still do', async ({ page, browser }) => {
    test.slow()
    const buy = async (email: string) => {
      const context = await browser.newContext()
      const fan = await context.newPage()
      await visitor(fan)
      const { pay, orderNumber } = await holdTickets(fan, { quantity: 2, email })
      await payWith(pay, cards.ok)
      await fan.waitForURL(/\/tickets\/order\//)
      await expect(fan.getByTestId('ticket')).toHaveCount(2)
      const codes = await fan.getByTestId('ticket').locator('.font-mono').allTextContents()
      await context.close()
      return { codes, orderNumber }
    }
    const refunded = await buy('e2e-door-refunded@example.com')
    const kept = await buy('e2e-door-kept@example.com')

    await doorLogin(page)
    expect((await scan(page, refunded.codes[0])).answer).toBe('ok')

    const admin = await (await browser.newContext()).newPage()
    await refundInAdmin(admin, 'orders', (await findOrder('orders', refunded.orderNumber)).id, 'Asked nicely')
    await admin.context().close()

    // The door screen was open the whole time.
    expect(await scan(page, refunded.codes[1])).toMatchObject({ answer: 'invalid', text: expect.stringContaining('Ticket is void.') })
    // Whoever was already in stays counted as in, and can't come in twice.
    expect((await scan(page, refunded.codes[0])).answer).toBe('already')
    expect((await scan(page, kept.codes[0])).answer).toBe('ok')
  })
})
