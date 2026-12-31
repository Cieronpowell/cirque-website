import { expect, test, type Browser, type Page } from '@playwright/test'

import { expectAccessible } from '../../helpers/axe'
import { holdTickets } from '../../helpers/journeys'
import { findOrder, liveTickets } from '../../helpers/orders'
import { changeTier, cleanupTickets, moveNight, seedTicketedEvent, switchFeatures, TICKET_EVENT_SLUG } from '../../helpers/seedTickets'
import { cards, emailsTo, PAID, payWith, REFUNDED, squareHistory, visitor, webhooksDelivered } from '../../helpers/standIn/browser'

const TIER = 'Tier 1'
const event = `/events/${TICKET_EVENT_SLUG}`

/** Someone else, in their own browser. */
async function newFan(browser: Browser) {
  const page = await (await browser.newContext()).newPage()
  await visitor(page)
  return page
}

async function join(page: Page, name: string, email: string) {
  await page.goto(event)
  const form = page.getByRole('form', { name: 'Join the waitlist' })
  await form.getByLabel('Name').fill(name)
  await form.getByLabel('Email').fill(email)
  await form.getByRole('button', { name: 'Join the waitlist' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeFocused()
  // They're in line once they've confirmed from their inbox.
  await page.goto(await linkIn(email, /Confirm your place on the waitlist/))
  await expectAccessible(page, 'confirming a place in line')
  await page.getByRole('button', { name: 'Confirm my place' }).click()
  await expect(page.getByTestId('place')).toHaveAttribute('data-state', 'waiting')
}

/** The path of the waitlist link in the newest email to someone, waiting for one with this subject. */
async function linkIn(email: string, subject: RegExp) {
  await expect.poll(async () => (await emailsTo(email)).at(-1)?.subject).toMatch(subject)
  return /\/tickets\/waitlist\/[A-Z2-9]{32}/.exec((await emailsTo(email)).at(-1)!.text)![0]
}

test.describe('A sold-out night', () => {
  test.beforeEach(async () => {
    await seedTicketedEvent()
    await moveNight(5)
    // Two $30 tickets in all.
    await changeTier('Early bird', { capacity: 0 })
    await changeTier(TIER, { capacity: 2 })
  })
  test.afterAll(async () => {
    await switchFeatures([])
    await cleanupTickets()
  })

  test('someone passes on their ticket, the next person buys it, and the money goes back', async ({ page: seller, browser }) => {
    test.slow()
    await switchFeatures(['waitlist'])
    const at = Date.now()
    const [sellerEmail, email, laterEmail] = ['seller', 'next', 'later'].map((who) => `e2e-pass-${who}-${at}@example.com`)
    await visitor(seller)
    const { pay, orderNumber } = await holdTickets(seller, { quantity: 2, tier: TIER, email: sellerEmail })
    await payWith(pay, cards.ok)
    await seller.waitForURL(/\/tickets\/order\//)
    await webhooksDelivered(orderNumber, PAID)

    const buyer = await newFan(browser)
    await buyer.goto(event)
    await expectAccessible(buyer, 'sold-out event page')
    await join(buyer, 'Nina Next', email)
    await join(await newFan(browser), 'Lou Later', laterEmail)
    const place = await linkIn(email, /Confirm your place/)
    await buyer.goto(place)
    await expect(buyer.getByRole('heading', { name: "You're next in line" })).toBeVisible()
    await buyer.goto(await linkIn(laterEmail, /Confirm your place/))
    await expect(buyer.getByRole('heading', { name: '1 ahead of you' })).toBeVisible()

    // The seller sees what comes back before agreeing. The card fee is $1.05 a ticket, and $1 of it was the booking fee.
    await seller.reload()
    const oldCode = await seller.getByTestId('ticket').first().locator('.font-mono').textContent()
    await seller.getByRole('button', { name: "Can't make it? Pass it on (ticket 1)" }).click()
    const ask = seller.getByRole('group', { name: 'Pass on ticket 1' })
    await expect(ask).toContainText('$29.95 goes back to your card')
    await expectAccessible(seller, 'passing on a ticket')
    await ask.getByRole('button', { name: 'Pass it on', exact: true }).click()
    await expect(seller.getByText('Up for the next person in line')).toBeVisible()

    expect(await linkIn(email, /is yours to buy/)).toBe(place)
    await buyer.goto(place)
    const form = buyer.getByRole('form', { name: 'Buy your ticket' })
    await expect(form.getByTestId('total')).toHaveText('$31.00')
    await expectAccessible(buyer, 'offered ticket')
    await form.getByRole('checkbox').check()
    await form.getByRole('button', { name: 'Continue to payment' }).click()
    const card = buyer.getByRole('region', { name: 'Pay for your ticket' })
    await payWith(card, cards.declined)
    await expect(card.getByRole('status')).toHaveText('Your card was declined. Please try another card.')
    await seller.reload()
    await expect(seller.getByText('Someone is paying for this ticket right now.')).toBeVisible()

    await payWith(card, cards.ok)
    await buyer.waitForURL(/\/tickets\/order\//)
    await expect(buyer.getByTestId('ticket')).toHaveCount(1)
    const bought = (await buyer.getByText(/^Order CQ-/).textContent())!.match(/CQ-\w+/)![0]
    await expect(buyer.getByTestId('ticket').locator('.font-mono')).not.toHaveText(oldCode!)

    await webhooksDelivered(orderNumber, [...PAID, ...REFUNDED])
    await webhooksDelivered(bought, PAID)
    expect((await squareHistory(bought)).payments.map((p) => p.amount_money.amount)).toEqual([3100])
    expect((await squareHistory(orderNumber)).refunds.map((r) => r.amount_money.amount)).toEqual([2995])
    expect(await findOrder('orders', orderNumber)).toMatchObject({ status: 'paid', refundedAmount: 29.95, refund: { status: 'COMPLETED' } })
    expect(await liveTickets(TICKET_EVENT_SLUG)).toBe(2)

    await seller.reload()
    await expect(seller.getByTestId('passed-on')).toContainText('$29.95 went back to your card')
    await expect(seller.getByTestId('ticket')).toHaveCount(1)
    expect((await emailsTo(sellerEmail)).at(-1)!.subject).toBe(`Your ticket found a new home (${orderNumber})`)
    await buyer.goto(place)
    await expect(buyer.getByRole('heading', { name: "You're in!" })).toBeVisible()
  })

  test('an offer can be turned down, and a ticket taken back', async ({ page: seller, browser }) => {
    test.slow()
    await switchFeatures(['waitlist'])
    const at = Date.now()
    const [first, second] = ['first', 'second'].map((who) => `e2e-turn-${who}-${at}@example.com`)
    await visitor(seller)
    const { pay } = await holdTickets(seller, { quantity: 2, tier: TIER, email: `e2e-turn-seller-${at}@example.com` })
    await payWith(pay, cards.ok)
    await seller.waitForURL(/\/tickets\/order\//)
    const fan = await newFan(browser)
    await join(fan, 'Fay First', first)
    await join(await newFan(browser), 'Sol Second', second)
    await seller.reload()
    await seller.getByRole('button', { name: /Pass it on \(ticket 2\)/ }).click()
    await seller.getByRole('button', { name: 'Pass it on', exact: true }).click()
    await expect(seller.getByText('Up for the next person in line')).toBeVisible()

    await fan.goto(await linkIn(first, /is yours to buy/))
    await fan.getByRole('button', { name: 'Leave the waitlist' }).click()
    await expect(fan.getByRole('heading', { name: "You've left the waitlist" })).toBeVisible()
    await fan.goto(await linkIn(second, /is yours to buy/))
    await expect(fan.getByRole('form', { name: 'Buy your ticket' })).toBeVisible()

    await seller.getByRole('button', { name: 'Take it back (ticket 2)' }).click()
    await expect(seller.getByRole('button', { name: /Pass it on \(ticket 2\)/ })).toBeVisible()
    await fan.goto(await linkIn(second, /has gone/))
    await expect(fan.getByRole('heading', { name: "You're next in line" })).toBeVisible()
    await expectAccessible(fan, 'place in line')
  })

  test('shows none of it while the feature is off', async ({ page, browser }) => {
    await switchFeatures([])
    await visitor(page)
    const { pay } = await holdTickets(page, { quantity: 2, tier: TIER, email: `e2e-off-${Date.now()}@example.com` })
    await payWith(pay, cards.ok)
    await page.waitForURL(/\/tickets\/order\//)
    await expect(page.getByTestId('ticket')).toHaveCount(2)
    await expect(page.getByTestId('pass-on')).toHaveCount(0)
    const fan = await newFan(browser)
    await fan.goto(event)
    await expect(fan.getByTestId('tier').filter({ hasText: TIER })).toHaveAttribute('data-state', 'sold-out')
    await expect(fan.getByRole('form', { name: 'Join the waitlist' })).toHaveCount(0)
    expect((await fan.goto(`/tickets/waitlist/${'A'.repeat(32)}`))!.status()).toBe(404)
  })
})
