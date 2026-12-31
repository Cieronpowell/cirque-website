/**
 * The money forecast: will this night make money, and how many people does it need? Pure logic, no
 * database. All results are in cents; what the team types in is in dollars.
 */
import { EXPENSE_CATEGORIES } from '@/collections/ticketing/LedgerEntries'
import { toCents } from '@/lib/ticketing/money'

export type CostKind = 'flat' | 'person' | 'percent'
export type CostCategory = (typeof EXPENSE_CATEGORIES)[number]['value']

/** The kinds of cost, without the ledger's income categories. */
export const COST_CATEGORIES = EXPENSE_CATEGORIES.filter((c) => !['door-sales', 'bar-merch', 'sponsorship'].includes(c.value))
export const categoryName = (value: string) => EXPENSE_CATEGORIES.find((c) => c.value === value)?.label ?? 'Other'

export type PlannedCost = {
  id: string
  label: string
  category: CostCategory
  /** flat: dollars for the night. person: dollars for each person through the door. percent: a share of ticket and door sales. */
  kind: CostKind
  amount: number
}

export type MoneyPlan = {
  costs: PlannedCost[]
  /** How many paying people the team expects. */
  people: number
  /** The most the room holds. */
  capacity: number
  /** Out of 100 people, how many pay at the door. */
  doorShare: number
  doorPrice: number
  /** Used only when the event has no ticket tiers yet. */
  ticketPrice: number
  /** Bar share, merch and anything else, per person. */
  extraPerPerson: number
  /** Sponsorship and other income that comes in whoever turns up. */
  fixedIncome: number
}

/**
 * Square's Canadian rates for a card typed in online, and tapped at the door. Shown on the page as
 * an estimate; once tickets sell, the real fees on those orders are used instead.
 */
export const ONLINE_FEE = { percent: 2.8, cents: 30 }
export const DOOR_FEE = { percent: 2.5, cents: 0 }

export type SellableTier = { name: string; price: number; capacity: number }

/** What the event has already done, from real orders and the accounts. */
export type Actuals = {
  /** Tickets sold online. */
  sold: number
  /** Cents from those tickets, after refunds and with booking fees. */
  income: number
  /** Cents Square took on them. */
  fees: number
  /** Cents of costs logged so far, by category. */
  logged: Partial<Record<CostCategory, number>>
}
export const NOTHING_YET: Actuals = { sold: 0, income: 0, fees: 0, logged: {} }

export type Night = { plan: MoneyPlan; tiers: SellableTier[]; actuals: Actuals; bookingFee?: number; /** Dollars on or off every ticket not sold yet. */ priceChange?: number }

export type Forecast = {
  people: number
  online: number
  door: number
  /** Cents. */
  ticketIncome: number
  doorIncome: number
  extraIncome: number
  fees: number
  costs: Array<{ category: CostCategory; amount: number; logged: number; overBudget: boolean }>
  costTotal: number
  profit: number
}

const feeOn = (cents: number, fee: { percent: number; cents: number }) => (cents > 0 ? (cents * fee.percent) / 100 + fee.cents : 0)

/**
 * The night's money if `people` pay to get in. Online tickets sell from the first tier up, as they
 * do on the site; anyone left over when the tiers are full pays at the door.
 */
export function forecast({ plan, tiers, actuals, bookingFee = 0, priceChange = 0 }: Night, people: number): Forecast {
  const byShare = people - Math.round((people * plan.doorShare) / 100)
  const forSale = tiers.length ? tiers : [{ name: 'Tickets', price: plan.ticketPrice, capacity: Infinity }]
  const onSale = Math.max(actuals.sold, forSale.reduce((n, t) => n + t.capacity, 0))
  // Tickets already sold are certain, so they come before anyone at the door.
  const online = Math.min(people, onSale, Math.max(byShare, actuals.sold))
  const door = people - online

  const alreadySold = Math.min(online, actuals.sold)
  const soldShare = actuals.sold ? alreadySold / actuals.sold : 0
  let ticketIncome = actuals.income * soldShare
  let fees = actuals.fees * soldShare

  let skip = actuals.sold
  let toSell = online - alreadySold
  for (const tier of forSale) {
    const gone = Math.min(skip, tier.capacity)
    skip -= gone
    const n = Math.min(toSell, tier.capacity - gone)
    if (n <= 0) continue
    toSell -= n
    const price = toCents(Math.max(0, tier.price + priceChange))
    const paid = price > 0 ? price + toCents(bookingFee) : 0
    ticketIncome += n * paid
    fees += n * feeOn(paid, ONLINE_FEE)
  }

  const doorPrice = toCents(Math.max(0, plan.doorPrice + priceChange))
  const doorIncome = door * doorPrice
  fees += door * feeOn(doorPrice, DOOR_FEE)

  const extraIncome = people * toCents(plan.extraPerPerson) + toCents(plan.fixedIncome)
  const takings = ticketIncome + doorIncome

  const costs = COST_CATEGORIES.map(({ value: category }) => {
    const planned = plan.costs
      .filter((c) => c.category === category)
      .reduce((n, c) => n + (c.kind === 'flat' ? toCents(c.amount) : c.kind === 'person' ? people * toCents(c.amount) : (takings * c.amount) / 100), 0)
    const logged = actuals.logged[category] ?? 0
    // A bill bigger than its budget counts in full; one under it may still have more to come.
    return { category, amount: Math.round(Math.max(planned, logged)), logged, overBudget: logged > Math.round(planned) }
  }).filter((c) => c.amount > 0)
  const costTotal = costs.reduce((n, c) => n + c.amount, 0)

  const whole = { ticketIncome: Math.round(ticketIncome), doorIncome, extraIncome, fees: Math.round(fees) }
  return { people, online, door, ...whole, costs, costTotal, profit: whole.ticketIncome + doorIncome + extraIncome - whole.fees - costTotal }
}

/** The fewest paying people that cover the costs, or null if a full room wouldn't. */
export function breakEven(night: Night): number | null {
  for (let n = 0; n <= night.plan.capacity; n++) if (forecast(night, n).profit >= 0) return n
  return null
}

/** Profit across every turnout, for the chart: about `steps` evenly spaced points, always with both ends. */
export function profitCurve(night: Night, steps = 60): Array<{ people: number; profit: number }> {
  const cap = night.plan.capacity
  const every = Math.max(1, Math.ceil(cap / steps))
  const points = []
  for (let n = 0; n < cap; n += every) points.push({ people: n, profit: forecast(night, n).profit })
  return [...points, { people: cap, profit: forecast(night, cap).profit }]
}

/** Whether the budget has anything in it yet. Without costs, every night looks like a winner. */
export const hasCosts = (plan: MoneyPlan, actuals: Actuals) => plan.costs.some((c) => c.amount > 0) || Object.values(actuals.logged).some((n) => (n ?? 0) > 0)

export const USUAL_CAPACITY = 300

/** Where a new plan starts: the room, the tiers' top price at the door, and an empty line for each usual cost. */
export function startingPlan({ venueCapacity, tiers }: { venueCapacity?: number | null; tiers: SellableTier[] }): MoneyPlan {
  const onSale = tiers.reduce((n, t) => n + t.capacity, 0)
  const capacity = Math.min(MAX_CAPACITY, venueCapacity || onSale || USUAL_CAPACITY)
  const cost = (id: string, label: string, category: CostCategory): PlannedCost => ({ id, label, category, kind: 'flat', amount: 0 })
  return {
    costs: [cost('artists', 'DJ fees', 'artists'), cost('venue', 'Venue hire', 'venue'), cost('production', 'Sound and lights', 'production'), cost('staff', 'Door and security', 'staff'), cost('marketing', 'Posters and ads', 'marketing')],
    people: Math.round(capacity * 0.7),
    capacity,
    doorShare: 20,
    doorPrice: tiers.reduce((n, t) => Math.max(n, t.price), 0) || 25,
    ticketPrice: 20,
    extraPerPerson: 0,
    fixedIncome: 0,
  }
}

export const MAX_CAPACITY = 5000
const MAX_DOLLARS = 1_000_000
export const MAX_COSTS = 40

/** Checks a plan sent by a browser. Returns the clean plan, or what's wrong with it. */
export function readPlan(value: unknown): { plan: MoneyPlan } | { error: string } {
  const p = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  if (!Array.isArray(p.costs)) return { error: 'Something went wrong sending the forecast. Try again.' }
  if (p.costs.length > MAX_COSTS) return { error: `A forecast can have up to ${MAX_COSTS} costs.` }
  const between = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max
  const costs: PlannedCost[] = []
  for (const raw of p.costs) {
    const c = (raw ?? {}) as Record<string, unknown>
    const label = typeof c.label === 'string' ? c.label.trim().slice(0, 100) : ''
    const category = COST_CATEGORIES.find((k) => k.value === c.category)?.value
    const kind = (['flat', 'person', 'percent'] as const).find((k) => k === c.kind)
    if (!category || !kind || typeof c.id !== 'string' || !c.id) return { error: 'Something went wrong sending the forecast. Try again.' }
    if (!between(c.amount, kind === 'percent' ? 100 : MAX_DOLLARS)) return { error: `${label || categoryName(category)}: check the amount.` }
    costs.push({ id: c.id.slice(0, 40), label: label || categoryName(category), category, kind, amount: c.amount as number })
  }
  if (!Number.isInteger(p.capacity) || !between(p.capacity, MAX_CAPACITY) || p.capacity === 0) return { error: `The room needs to hold between 1 and ${MAX_CAPACITY} people.` }
  if (!Number.isInteger(p.people) || !between(p.people, p.capacity as number)) return { error: "The turnout can't be more than the room holds." }
  if (!between(p.doorShare, 100)) return { error: 'People paying at the door has to be between 0 and 100%.' }
  for (const k of ['doorPrice', 'ticketPrice', 'extraPerPerson', 'fixedIncome'] as const) if (!between(p[k], MAX_DOLLARS)) return { error: 'Check the prices: one of them is not a number.' }
  const { people, capacity, doorShare, doorPrice, ticketPrice, extraPerPerson, fixedIncome } = p as unknown as MoneyPlan
  return { plan: { costs, people, capacity, doorShare, doorPrice, ticketPrice, extraPerPerson, fixedIncome } }
}
