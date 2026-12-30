import { describe, expect, it } from 'vitest'

import { breakEven, forecast, hasCosts, NOTHING_YET, profitCurve, readPlan, startingPlan, type MoneyPlan, type Night, type PlannedCost } from '@/lib/plan/money'

const cost = (over: Partial<PlannedCost>): PlannedCost => ({ id: 'c', label: 'Cost', category: 'other', kind: 'flat', amount: 0, ...over })
const plan = (over: Partial<MoneyPlan> = {}): MoneyPlan => ({ costs: [], people: 100, capacity: 300, doorShare: 0, doorPrice: 30, ticketPrice: 20, extraPerPerson: 0, fixedIncome: 0, ...over })
const tiers = [
  { name: 'Early', price: 20, capacity: 50 },
  { name: 'Late', price: 30, capacity: 100 },
]
const night = (over: Partial<Night> = {}): Night => ({ plan: plan(), tiers, actuals: NOTHING_YET, ...over })

describe('forecast', () => {
  it('sells the first tier, then the next, then the door', () => {
    const f = forecast(night(), 160)
    expect(f).toMatchObject({ online: 150, door: 10, ticketIncome: 50 * 2000 + 100 * 3000, doorIncome: 10 * 3000 })
    // 2.8% + 30c on each online ticket, 2.5% at the door.
    expect(f.fees).toBe(Math.round(50 * (56 + 30) + 100 * (84 + 30) + 10 * 75))
    expect(f.profit).toBe(f.ticketIncome + f.doorIncome - f.fees)
  })

  it('sends the share that pays at the door there', () => {
    expect(forecast(night({ plan: plan({ doorShare: 25 }) }), 40)).toMatchObject({ online: 30, door: 10 })
  })

  it('charges costs for the night, per person and as a share of sales', () => {
    const costs = [cost({ amount: 500 }), cost({ category: 'staff', kind: 'person', amount: 2 }), cost({ category: 'artists', kind: 'percent', amount: 50 })]
    const f = forecast(night({ plan: plan({ costs }) }), 10)
    expect(f.costs.map((c) => [c.category, c.amount])).toEqual([['artists', 10_000], ['staff', 2000], ['other', 50_000]])
    expect(f.costTotal).toBe(62_000)
  })

  it('adds the bar share and sponsors', () => {
    expect(forecast(night({ plan: plan({ extraPerPerson: 1.5, fixedIncome: 200 }) }), 10).extraIncome).toBe(1500 + 20_000)
  })

  it('uses real sales and fees for tickets already sold, and prices only for the rest', () => {
    // 60 sold with a promo code, for less than full price.
    const actuals = { sold: 60, income: 90_000, fees: 4000, logged: {} }
    const f = forecast(night({ actuals, priceChange: 5 }), 61)
    // All 50 Early and 10 Late are gone, so the next is a $30 Late, tried at $35.
    expect(f.ticketIncome).toBe(90_000 + 3500)
    expect(f.fees).toBe(Math.round(4000 + 98 + 30))
  })

  it('never sends someone who already has a ticket to the door', () => {
    const actuals = { sold: 60, income: 90_000, fees: 0, logged: {} }
    expect(forecast(night({ plan: plan({ doorShare: 50 }), actuals }), 80)).toMatchObject({ online: 60, door: 20 })
    // Fewer turning up than have paid: their money, in proportion.
    expect(forecast(night({ actuals }), 30)).toMatchObject({ online: 30, door: 0, ticketIncome: 45_000 })
  })

  it('counts the booking fee, but not on free tickets', () => {
    const free = [{ name: 'Free', price: 0, capacity: 5 }, { name: 'Paid', price: 10, capacity: 5 }]
    expect(forecast(night({ tiers: free, bookingFee: 1 }), 6)).toMatchObject({ ticketIncome: 1100, fees: Math.round(1100 * 0.028 + 30) })
  })

  it('counts a bill bigger than its budget in full, and keeps the budget when the bill is smaller', () => {
    const costs = [cost({ category: 'venue', amount: 500 }), cost({ category: 'artists', amount: 800 })]
    const f = forecast(night({ plan: plan({ costs }), actuals: { ...NOTHING_YET, logged: { venue: 65_000, artists: 10_000, travel: 5000 } } }), 0)
    expect(f.costs).toEqual([
      { category: 'artists', amount: 80_000, logged: 10_000, overBudget: false },
      { category: 'venue', amount: 65_000, logged: 65_000, overBudget: true },
      { category: 'travel', amount: 5000, logged: 5000, overBudget: true },
    ])
  })

  it('uses the plan’s own price before there are tiers', () => {
    expect(forecast(night({ tiers: [] }), 100)).toMatchObject({ online: 100, door: 0, ticketIncome: 200_000 })
  })
})

describe('break-even', () => {
  const costs = [cost({ amount: 1000 })]
  it('is the first turnout that covers the costs', () => {
    const n = night({ plan: plan({ costs }) })
    const need = breakEven(n)!
    expect(forecast(n, need).profit).toBeGreaterThanOrEqual(0)
    expect(forecast(n, need - 1).profit).toBeLessThan(0)
  })
  it('drops when tickets cost more', () => {
    expect(breakEven(night({ plan: plan({ costs }), priceChange: 5 }))!).toBeLessThan(breakEven(night({ plan: plan({ costs }) }))!)
  })
  it('is 0 with nothing to pay, and null when a full room is not enough', () => {
    expect(breakEven(night())).toBe(0)
    expect(breakEven(night({ plan: plan({ costs: [cost({ amount: 90_000 })] }) }))).toBeNull()
  })
  it('knows whether any costs are in yet', () => {
    expect(hasCosts(plan({ costs: [cost({})] }), NOTHING_YET)).toBe(false)
    expect(hasCosts(plan({ costs }), NOTHING_YET)).toBe(true)
    expect(hasCosts(plan(), { ...NOTHING_YET, logged: { venue: 1 } })).toBe(true)
  })
})

it('draws the curve from an empty room to a full one', () => {
  for (const capacity of [1, 7, 300, 5000]) {
    const curve = profitCurve(night({ plan: plan({ capacity }) }))
    expect(curve[0].people).toBe(0)
    expect(curve.at(-1)!.people).toBe(capacity)
    expect(curve.length).toBeLessThanOrEqual(62)
    expect(new Set(curve.map((p) => p.people)).size).toBe(curve.length)
  }
})

describe('plans', () => {
  it('starts from the room and the top ticket price, and is allowed to be saved', () => {
    const p = startingPlan({ venueCapacity: 250, tiers })
    expect(p).toMatchObject({ capacity: 250, people: 175, doorPrice: 30 })
    expect(readPlan(p)).toEqual({ plan: p })
    expect(startingPlan({ tiers }).capacity).toBe(150)
    expect(startingPlan({ tiers: [] }).capacity).toBe(300)
  })

  it('names a cost left blank after its type', () => {
    expect(readPlan(plan({ costs: [cost({ label: ' ', category: 'venue' })] }))).toMatchObject({ plan: { costs: [{ label: 'Venue' }] } })
  })

  it.each([
    ['nothing', null],
    ['a minus cost', plan({ costs: [cost({ amount: -1 })] })],
    ['over 100%', plan({ costs: [cost({ kind: 'percent', amount: 101 })] })],
    ['an income category as a cost', plan({ costs: [cost({ category: 'door-sales' })] })],
    ['a room for no one', plan({ capacity: 0, people: 0 })],
    ['a huge room', plan({ capacity: 1_000_000 })],
    ['more people than fit', plan({ people: 301 })],
    ['a price that is not a number', plan({ doorPrice: NaN })],
    ['a door share over 100', plan({ doorShare: 120 })],
    ['too many costs', plan({ costs: Array.from({ length: 41 }, () => cost({})) })],
  ])('refuses %s', (_, value) => expect(readPlan(value)).toHaveProperty('error'))
})
