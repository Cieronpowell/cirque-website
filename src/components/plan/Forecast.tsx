'use client'

import { useState } from 'react'

import { breakEven, COST_CATEGORIES, categoryName, DOOR_FEE, forecast, hasCosts, MAX_COSTS, ONLINE_FEE, profitCurve, type CostKind, type MoneyPlan, type Night, type PlannedCost } from '@/lib/plan/money'
import { newId } from '@/lib/plan/runSheet'
import type { ForecastData } from '@/lib/plan/store'
import { NumberBox } from './NumberBox'
import { ProfitChart } from './ProfitChart'
import { SAVE_TEXT, useSavedPlan } from './useSavedPlan'

const whole = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 })
/** Whole dollars: a forecast isn't good to the cent. */
export const dollars = (cents: number) => whole.format(Math.round(cents / 100) || 0).replace('-', '−')
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

const KINDS: Array<{ value: CostKind; label: string }> = [
  { value: 'flat', label: '$ for the night' },
  { value: 'person', label: '$ per person' },
  { value: 'percent', label: '% of ticket sales' },
]
const PRICE_STEP = 5

export function Forecast({ data }: { data: ForecastData }) {
  const { tiers, actuals, bookingFee, ended } = data
  const { value: plan, change, state, error } = useSavedPlan<MoneyPlan>({ url: `/api/money-plan/${data.eventId}`, initial: data.plan, rev: data.rev })
  // Only a what-if: never saved, and never changes what's on sale.
  const [priceChange, setPriceChange] = useState(0)

  const night: Night = { plan, tiers, actuals, bookingFee, priceChange }
  const costed = hasCosts(plan, actuals)
  const need = breakEven(night)
  const at = forecast(night, plan.people)
  const full = forecast(night, plan.capacity)
  const set = (over: Partial<MoneyPlan>) => change({ ...plan, ...over })
  const setCost = (id: string, over: Partial<PlannedCost>) => set({ costs: plan.costs.map((c) => (c.id === id ? { ...c, ...over } : c)) })
  const lowest = Math.min(plan.ticketPrice, plan.doorPrice, ...tiers.map((t) => t.price))

  return (
    <main className="plan">
      <div className="plan-top">
        <Verdict costed={costed} need={need} sold={actuals.sold} full={full.profit} capacity={plan.capacity} ended={ended} />
        <p role="status" className={`plan-saved plan-saved--${state}`}>
          {state === 'refused' ? error : SAVE_TEXT[state]}
        </p>
      </div>

      {ended && <HowItWent data={data} plan={plan} />}

      <div className="plan-cols">
        <div className="plan-stack">
          <section className="cirque-card" aria-labelledby="fc-turnout">
            <h2 id="fc-turnout">If {people(plan.people)} pay to get in</h2>
            <p className="plan-profit" data-testid="profit" data-loss={at.profit < 0}>
              {dollars(Math.abs(at.profit))} {at.profit < 0 ? 'loss' : 'profit'}
            </p>
            <ProfitChart points={profitCurve(night)} people={plan.people} capacity={plan.capacity} need={costed ? need : null} dollars={dollars} onPick={(n) => set({ people: n })} />
            <label className="plan-slider">
              <span>How many people pay to get in</span>
              <input
                type="range"
                min={0}
                max={plan.capacity}
                value={plan.people}
                aria-valuetext={`${people(plan.people)}, ${dollars(Math.abs(at.profit))} ${at.profit < 0 ? 'loss' : 'profit'}`}
                onChange={(e) => set({ people: Number(e.target.value) })}
              />
            </label>
            <div className="plan-whatif">
              <div>
                <strong>What if tickets cost {priceChange === 0 ? 'more or less' : `$${Math.abs(priceChange)} ${priceChange > 0 ? 'more' : 'less'}`}?</strong>
                <span className="plan-more">Only a try-out. Prices on sale don’t change.</span>
              </div>
              <div className="plan-buttons">
                <button type="button" className="cirque-button cirque-button--ghost" disabled={lowest + priceChange - PRICE_STEP < 0} onClick={() => setPriceChange(priceChange - PRICE_STEP)}>
                  −$5
                </button>
                <button type="button" className="cirque-button cirque-button--ghost" onClick={() => setPriceChange(priceChange + PRICE_STEP)}>
                  +$5
                </button>
                {priceChange !== 0 && (
                  <button type="button" className="cirque-button cirque-button--ghost" onClick={() => setPriceChange(0)}>
                    Reset
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="cirque-card" aria-labelledby="fc-break">
            <h2 id="fc-break">Where the money goes</h2>
            <table className="plan-sums">
              <tbody>
                <Row label={`Online tickets, ${at.online}`} cents={at.ticketIncome} />
                <Row label={`At the door, ${at.door}`} cents={at.doorIncome} />
                {at.extraIncome > 0 && <Row label="Other income" cents={at.extraIncome} />}
                <Row label="Card fees" cents={-at.fees} />
                {at.costs.map((c) => (
                  <Row key={c.category} label={categoryName(c.category)} cents={-c.amount} note={c.overBudget ? `over budget: ${dollars(c.logged)} logged` : c.logged ? `${dollars(c.logged)} logged so far` : ''} />
                ))}
              </tbody>
              <tfoot>
                <Row label={at.profit < 0 ? 'Loss' : 'Profit'} cents={at.profit} />
              </tfoot>
            </table>
            <p className="plan-more">
              Before GST. Card fees use Square’s rates for Canada: {ONLINE_FEE.percent}% plus {ONLINE_FEE.cents}¢ online, counted on every ticket, and {DOOR_FEE.percent}% at the door.
            </p>
          </section>
        </div>

        <div className="plan-stack">
          <section className="cirque-card" aria-labelledby="fc-costs">
            <h2 id="fc-costs">Costs</h2>
            <ul className="plan-costs">
              {plan.costs.map((c) => (
                <li key={c.id}>
                  <input type="text" aria-label="What for" value={c.label} placeholder={categoryName(c.category)} maxLength={100} onChange={(e) => setCost(c.id, { label: e.target.value })} />
                  <NumberBox label={`Amount for ${c.label || categoryName(c.category)}`} hideLabel value={c.amount} max={c.kind === 'percent' ? 100 : undefined} onChange={(amount) => setCost(c.id, { amount })} />
                  <select
                    aria-label={`How ${c.label || categoryName(c.category)} is charged`}
                    value={c.kind}
                    onChange={(e) => {
                      const kind = e.target.value as CostKind
                      setCost(c.id, { kind, amount: kind === 'percent' ? Math.min(100, c.amount) : c.amount })
                    }}
                  >
                    {KINDS.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <select aria-label={`Type of cost for ${c.label || categoryName(c.category)}`} value={c.category} onChange={(e) => setCost(c.id, { category: e.target.value as PlannedCost['category'] })}>
                    {COST_CATEGORIES.map((k) => (
                      <option key={k.value} value={k.value}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="plan-remove" aria-label={`Remove ${c.label || categoryName(c.category)}`} onClick={() => set({ costs: plan.costs.filter((x) => x.id !== c.id) })}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            {plan.costs.length < MAX_COSTS && (
              <button type="button" className="cirque-button cirque-button--ghost" onClick={() => set({ costs: [...plan.costs, { id: newId(), label: '', category: 'other', kind: 'flat', amount: 0 }] })}>
                Add a cost
              </button>
            )}
          </section>

          <section className="cirque-card" aria-labelledby="fc-guess">
            <h2 id="fc-guess">Tickets and turnout</h2>
            {tiers.length > 0 ? (
              <ul className="plan-tiers">
                {tiers.map((t, i) => (
                  <li key={i}>
                    <span>{t.name}</span>
                    <span>
                      {t.capacity} at {t.price === 0 ? 'no charge' : `$${t.price}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <NumberBox label="Online ticket price ($)" value={plan.ticketPrice} onChange={(ticketPrice) => set({ ticketPrice })} />
            )}
            <div className="plan-pair">
              <NumberBox
                label="Room holds"
                value={plan.capacity}
                whole
                min={1}
                max={5000}
                whenDone
                onChange={(capacity) => set({ capacity, people: Math.min(plan.people, capacity) })}
              />
              <NumberBox label="Door price ($)" value={plan.doorPrice} onChange={(doorPrice) => set({ doorPrice })} />
              <NumberBox label="Pay at the door (%)" value={plan.doorShare} max={100} onChange={(doorShare) => set({ doorShare })} />
              <NumberBox label="Bar and merch, each ($)" value={plan.extraPerPerson} onChange={(extraPerPerson) => set({ extraPerPerson })} />
              <NumberBox label="Sponsors ($)" value={plan.fixedIncome} onChange={(fixedIncome) => set({ fixedIncome })} />
            </div>
          </section>
        </div>
      </div>
    </main>
  )
}

function Verdict({ costed, need, sold, full, capacity, ended }: { costed: boolean; need: number | null; sold: number; full: number; capacity: number; ended: boolean }) {
  if (!costed) return <Headline title="What will this night cost?" text="Fill in the costs and this works out how many people you need." />
  if (need === null) return <Headline title="A full room wouldn’t cover this" text={`With ${people(capacity)} in, it still loses ${dollars(-full)}. Try a higher price or lower costs.`} />
  if (ended) return <Headline title={`It needed ${people(need)} to cover its costs`} />
  const title = need === 0 ? 'Costs are covered before anyone comes' : `You need ${people(need)} to cover the costs`
  const togo = need - sold
  return <Headline title={title} text={sold ? `${sold} sold so far. ${togo > 0 ? `${togo} to go.` : 'Every ticket from here is profit.'}` : `A full room of ${capacity} makes ${dollars(full)}.`} />
}

const Headline = ({ title, text }: { title: string; text?: string }) => (
  <div className="plan-headline" data-testid="verdict">
    <h2>{title}</h2>
    {text && <p>{text}</p>}
  </div>
)

function Row({ label, cents, note }: { label: string; cents: number; note?: string }) {
  return (
    <tr>
      <th scope="row">
        {label}
        {note && <span className="plan-more">{note}</span>}
      </th>
      <td>{dollars(cents)}</td>
    </tr>
  )
}

/** Once the night has ended: what was planned beside what really happened. */
function HowItWent({ data, plan }: { data: ForecastData; plan: MoneyPlan }) {
  // What was expected, without the real bills and sales mixed in.
  const planned = forecast({ plan, tiers: data.tiers, actuals: { sold: 0, income: 0, fees: 0, logged: {} }, bookingFee: data.bookingFee }, plan.people)
  const { result } = data
  const rows: Array<[string, number, number]> = [
    ['Online tickets', planned.ticketIncome, result.ticketIncome],
    ['Door, bar and other income', planned.doorIncome + planned.extraIncome, result.otherIncome],
    ['Card fees', -planned.fees, -result.fees],
    ['Costs', -planned.costTotal, -result.costs],
  ]
  return (
    <section className="cirque-card" aria-labelledby="fc-result" data-testid="how-it-went">
      <h2 id="fc-result">How it went</h2>
      <table className="plan-sums">
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col">Forecast</th>
            <th scope="col">Real</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, was, is]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{dollars(was)}</td>
              <td>{dollars(is)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Left over</th>
            <td>{dollars(planned.profit)}</td>
            <td>{dollars(result.profit)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="plan-more">Real numbers come from ticket orders and what’s logged under Income and expenses, so log the door takings and every bill first.</p>
    </section>
  )
}
