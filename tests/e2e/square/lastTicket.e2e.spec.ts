import { expect, test, type Browser } from '@playwright/test'

import { holdTickets, pickTickets } from '../../helpers/journeys'
import { findOrder, liveTickets, runOutHold } from '../../helpers/orders'
import { changeTier, cleanupTickets, seedTicketedEvent, TICKET_EVENT_SLUG } from '../../helpers/seedTickets'
import { cards, emailsTo, PAID, payWith, REFUNDED, releaseMessages, squareHistory, visitor, webhooksDelivered } from '../../helpers/standIn/browser'

const TIER = 'Tier 1'

/** Someone else, in their own browser. */
async function newFan(browser: Browser) {
  const page = await (await browser.newContext()).newPage()
  await visitor(page)
  return page
}

test.describe('One ticket left', () => {
  test.beforeEach(async () => {
    await seedTicketedEvent()
    // Early bird is gone and Tier 1 has one left.
    await changeTier('Early bird', { capacity: 0 })
    await changeTier(TIER, { capacity: 1 })
  })
  test.afterAll(cleanupTickets)

  test('two fans go for it at the same moment, and it is never sold twice', async ({ browser }) => {
    const pick = (email: string) => ({ quantity: 1, tier: TIER, email })
    const fans = await Promise.all(
      ['e2e-last-a@example.com', 'e2e-last-b@example.com'].map(async (email) => pickTickets(await newFan(browser), pick(email))),
    )
    await Promise.all(fans.map((f) => f.submit.click()))
    // Each is either on the card form or told that it has gone.
    for (const f of fans) await expect(f.pay.or(f.form.getByRole('status').filter({ hasText: /sold out|not on sale/ }))).toBeVisible()
    const holding = []
    for (const f of fans) if (await f.pay.isVisible()) holding.push(f)
    // In a dead heat both can be turned away, but both can never hold it.
    expect(holding.length).toBeLessThanOrEqual(1)

    // Whoever holds it, or comes back for it, can pay; nobody else can get one.
    const winner = holding[0]?.pay ?? (await holdTickets(await newFan(browser), pick('e2e-last-c@example.com'))).pay
    await payWith(winner, cards.ok)
    await winner.page().waitForURL(/\/tickets\/order\//)
    await expect(winner.page().getByTestId('ticket')).toHaveCount(1)
    const late = await newFan(browser)
    await late.goto(`/events/${TICKET_EVENT_SLUG}`)
    await expect(late.getByTestId('tier').filter({ hasText: TIER })).toHaveAttribute('data-state', 'sold-out')
    expect(await liveTickets(TICKET_EVENT_SLUG)).toBe(1)
  })

  test('when the hold runs out at the card form, the card is not charged and someone else can buy it', async ({ browser }) => {
    const slow = await newFan(browser)
    const { pay, orderNumber } = await holdTickets(slow, { quantity: 1, tier: TIER, email: 'e2e-slow@example.com' })
    await runOutHold(orderNumber)

    const quick = await newFan(browser)
    const bought = await holdTickets(quick, { quantity: 1, tier: TIER, email: 'e2e-quick@example.com' })
    await payWith(bought.pay, cards.ok)
    await quick.waitForURL(/\/tickets\/order\//)

    await payWith(pay, cards.ok)
    await expect(slow.getByRole('form', { name: 'Buy tickets' }).getByRole('status')).toHaveText(
      'Your tickets were only held for a few minutes. Please pick them again.',
    )
    await expect(pay).toHaveCount(0)
    expect((await squareHistory(orderNumber)).payments).toEqual([])
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'expired' })
    expect(await liveTickets(TICKET_EVENT_SLUG)).toBe(1)
  })

  test('the card form counts down and offers to start again', async ({ page }) => {
    await visitor(page)
    await page.clock.install()
    const { pay } = await holdTickets(page, { quantity: 1, tier: TIER, email: 'e2e-countdown@example.com' })
    await expect(pay.getByTestId('hold-timer')).toHaveText(/^Tickets held for \d+:\d\d$/)
    await page.clock.fastForward('10:01')
    await expect(pay.getByTestId('hold-timer')).toHaveText('Your hold has run out.')
    await expect(pay.getByRole('button', { name: /^Pay/ })).toHaveCount(0)
    await pay.getByRole('button', { name: 'Pick tickets again' }).click()
    await expect(page.getByRole('form', { name: 'Buy tickets' })).toBeVisible()
  })

  test('a payment that reaches us after the ticket was sold to someone else is refunded, with an apology', async ({ browser }) => {
    const slow = await newFan(browser)
    const email = `e2e-late-${Date.now()}@example.com`
    const { pay, orderNumber } = await holdTickets(slow, { quantity: 1, tier: TIER, email })
    await payWith(pay, cards.late)
    await expect(pay.getByRole('status')).toHaveText('The payment did not go through. Please try again.')
    await runOutHold(orderNumber)

    const quick = await newFan(browser)
    const bought = await holdTickets(quick, { quantity: 1, tier: TIER, email: 'e2e-quick@example.com' })
    await payWith(bought.pay, cards.ok)
    await quick.waitForURL(/\/tickets\/order\//)

    await releaseMessages(orderNumber)
    await webhooksDelivered(orderNumber, [...PAID, ...REFUNDED])
    const { payments, refunds } = await squareHistory(orderNumber)
    expect(refunds.map((r) => r.amount_money)).toEqual(payments.map((p) => p.amount_money))
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'refunded', refundedAmount: 31 })
    expect((await emailsTo(email)).map((e) => e.subject)).toEqual([`Sorry, those tickets sold out (${orderNumber})`])
    expect(await liveTickets(TICKET_EVENT_SLUG)).toBe(1)
  })
})
