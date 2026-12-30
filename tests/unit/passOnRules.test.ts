import { describe, expect, it } from 'vitest'

import type { Order } from '@/payload-types'
import { offerEnds, passOnMoney } from '@/lib/passOn/rules'

const now = new Date('2027-01-10T20:00:00Z')
const inHours = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString()

describe('how long someone has to buy an offered ticket', () => {
  it.each([
    ['the full time when the night is far off', 24 * 8, 12, 12],
    ['a quarter of the time left when that is shorter', 24, 12, 6],
    ['never under an hour', 3, 12, 1],
    ['a quarter of the time left, even when set to 72 hours', 48, 72, 12],
  ])('gives %s', (_, hoursLeft, setting, expected) => {
    expect(offerEnds(now, inHours(hoursLeft), setting)?.toISOString()).toBe(inHours(expected))
  })

  it('asks nobody in the last hour, or after the start', () => {
    expect(offerEnds(now, inHours(0.99), 12)).toBeNull()
    expect(offerEnds(now, inHours(-1), 12)).toBeNull()
    expect(offerEnds(now, inHours(1), 12)?.toISOString()).toBe(inHours(1))
  })
})

type Line = { tier: number; quantity: number; unitPrice: number }
const order = (items: Line[], over: Partial<Order> = {}) => {
  const subtotal = items.reduce((n, i) => n + i.quantity * i.unitPrice, 0)
  return { items, subtotal, discount: 0, bookingFee: 0, gst: 0, total: subtotal, processingFee: 0, ...over }
}

describe('the money for a passed-on ticket', () => {
  it('takes the real card fee off when the owner covers it', () => {
    const bought = order([{ tier: 1, quantity: 1, unitPrice: 30 }], { processingFee: 1.14 })
    expect(passOnMoney(bought, 1, true)).toEqual({ price: 3000, payback: 2886, gst: 0, fee: 114 })
    expect(passOnMoney(bought, 1, false)).toEqual({ price: 3000, payback: 3000, gst: 0, fee: 0 })
  })

  it("uses Square's usual price until Square reports the real fee", () => {
    expect(passOnMoney(order([{ tier: 1, quantity: 1, unitPrice: 30 }]), 1, true)).toMatchObject({ fee: 114, payback: 2886 })
  })

  it('keeps the booking fee, and counts it towards the card fee', () => {
    const bought = order([{ tier: 1, quantity: 2, unitPrice: 25 }], { bookingFee: 2, total: 52, processingFee: 1.76 })
    // 88 cents of card fee each, and each paid a $1 booking fee.
    expect(passOnMoney(bought, 1, true)).toEqual({ price: 2500, payback: 2500, gst: 0, fee: 0 })
    expect(passOnMoney({ ...bought, bookingFee: 1, total: 51 }, 1, true)).toMatchObject({ fee: 38, payback: 2462 })
  })

  it('gives back what they paid after a discount, while the next person pays face value', () => {
    const bought = order([{ tier: 1, quantity: 2, unitPrice: 30 }], { discount: 30, total: 30 })
    expect(passOnMoney(bought, 1, false)).toEqual({ price: 3000, payback: 1500, gst: 0, fee: 0 })
  })

  it('gives back the GST on the ticket, but not on the booking fee', () => {
    const bought = order([{ tier: 1, quantity: 1, unitPrice: 20 }], { bookingFee: 2, gst: 1.1, total: 23.1 })
    expect(passOnMoney(bought, 1, false)).toEqual({ price: 2000, payback: 2100, gst: 100, fee: 0 })
  })

  it('never gives back more than was paid when every ticket is passed on', () => {
    for (const discount of [0, 0.01, 7, 10, 33.33]) {
      const items = [
        { tier: 1, quantity: 3, unitPrice: 19.99 },
        { tier: 2, quantity: 2, unitPrice: 35 },
      ]
      const gst = Math.round((129.97 - discount) * 5) / 100
      const total = 129.97 - discount + gst
      const bought = order(items, { discount, gst, total })
      const back = passOnMoney(bought, 1, false)!.payback * 3 + passOnMoney(bought, 2, false)!.payback * 2
      expect(back).toBeLessThanOrEqual(Math.round(total * 100))
      expect(back).toBeGreaterThan(Math.round(total * 100) - 10)
    }
  })

  it('has nothing to give back for a free ticket, one the fee would swallow, or one not in the order', () => {
    expect(passOnMoney(order([{ tier: 1, quantity: 1, unitPrice: 0 }]), 1, true)).toBeNull()
    expect(passOnMoney(order([{ tier: 1, quantity: 1, unitPrice: 20 }], { discount: 20, total: 0 }), 1, true)).toBeNull()
    expect(passOnMoney(order([{ tier: 1, quantity: 1, unitPrice: 0.25 }]), 1, true)).toBeNull()
    expect(passOnMoney(order([{ tier: 1, quantity: 1, unitPrice: 20 }]), 2, true)).toBeNull()
  })
})
