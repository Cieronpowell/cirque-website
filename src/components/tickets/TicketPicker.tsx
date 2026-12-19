'use client'

import { useActionState, useMemo, useState } from 'react'

import { buyTicketsAction, type BuyState } from '@/lib/ticketing/actions'
import { formatCents } from '@/lib/ticketing/money'
import { computeTotals } from '@/lib/ticketing/pricing'
import { ArrowIcon } from '../Icons'

export type PickerTier = {
  id: string
  name: string
  description?: string | null
  /** cents */
  price: number
  remaining: number
  state: 'on-sale' | 'sold-out' | 'not-yet' | 'ended' | 'locked'
  salesStart?: string | null
}

type Props = {
  eventId: string
  tiers: PickerTier[]
  salesOpen: boolean
  bookingFeePerTicket: number
  gstEnabled: boolean
  gstRate: number
  maxPerOrder: number
  refundPolicy: string
}

const STATE_LABEL: Record<PickerTier['state'], string> = {
  'on-sale': '',
  'sold-out': 'Sold out',
  'not-yet': 'Coming soon',
  ended: 'Sales ended',
  locked: 'Opens when the tier above sells out',
}

const inputClass =
  'w-full rounded-sm border-2 border-circus bg-cream/60 px-3 py-2 text-ink placeholder:text-ink/50 aria-[invalid=true]:border-ember'

export function TicketPicker(props: Props) {
  const [state, action, pending] = useActionState<BuyState, FormData>(buyTicketsAction, { status: 'idle' })
  const [qty, setQty] = useState<Record<string, number>>({})
  const err = (field: string) => state.status === 'error' && state.field === field

  const totals = useMemo(
    () =>
      computeTotals(
        props.tiers.map((t) => ({ tierId: t.id, name: t.name, unitPrice: t.price, quantity: qty[t.id] ?? 0 })),
        null,
        props,
      ),
    [props, qty],
  )
  const anyOnSale = props.tiers.some((t) => t.state === 'on-sale')

  return (
    <form action={action} className="space-y-4 rounded-lg border-2 border-circus bg-cream/70 p-5" aria-label="Buy tickets">
      <h2 className="font-display text-2xl text-circus">Tickets</h2>
      <input type="hidden" name="eventId" value={props.eventId} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      <ul className="space-y-3">
        {props.tiers.map((t) => {
          const max = Math.min(t.remaining, props.maxPerOrder)
          return (
            <li key={t.id} className="flex items-center justify-between gap-3 border-b border-sepia/30 pb-3" data-testid="tier">
              <div>
                <p className="font-bold">{t.name}</p>
                {t.description && <p className="text-sm text-sepia">{t.description}</p>}
                <p className="text-sm">
                  {formatCents(t.price)}
                  {t.state !== 'on-sale' && <span className="tracked ml-2 text-xs text-circus">{STATE_LABEL[t.state]}</span>}
                </p>
              </div>
              {t.state === 'on-sale' && props.salesOpen ? (
                <label>
                  <span className="sr-only">How many {t.name} tickets</span>
                  <select
                    name={`qty-${t.id}`}
                    value={qty[t.id] ?? 0}
                    onChange={(e) => setQty({ ...qty, [t.id]: Number(e.target.value) })}
                    className="rounded-sm border-2 border-circus bg-cream px-2 py-1"
                  >
                    {Array.from({ length: max + 1 }, (_, i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </li>
          )
        })}
      </ul>

      {!props.salesOpen ? (
        <p className="text-sm text-sepia">Online sales open soon.</p>
      ) : !anyOnSale ? (
        <p className="text-sm text-sepia">No tickets on sale right now.</p>
      ) : (
        <>
          <div className="grid gap-3">
            <label className="block text-sm">
              Name
              <input name="name" required autoComplete="name" aria-invalid={err('name')} className={inputClass} />
            </label>
            <label className="block text-sm">
              Email (tickets are sent here)
              <input name="email" type="email" required autoComplete="email" aria-invalid={err('email')} className={inputClass} />
            </label>
            <label className="block text-sm">
              Promo code (optional)
              <input name="promoCode" autoCapitalize="characters" aria-invalid={err('promoCode')} className={inputClass} />
            </label>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="acceptPolicy" required className="mt-1" aria-invalid={err('acceptPolicy')} />
            <span>
              I agree: <em>{props.refundPolicy}</em>
            </span>
          </label>

          {totals.ticketCount > 0 && (
            <dl className="space-y-1 text-sm" aria-label="Order summary">
              <div className="flex justify-between">
                <dt>Tickets ({totals.ticketCount})</dt>
                <dd>{formatCents(totals.subtotal)}</dd>
              </div>
              {totals.bookingFee > 0 && (
                <div className="flex justify-between">
                  <dt>Booking fee</dt>
                  <dd>{formatCents(totals.bookingFee)}</dd>
                </div>
              )}
              {totals.gst > 0 && (
                <div className="flex justify-between">
                  <dt>GST</dt>
                  <dd>{formatCents(totals.gst)}</dd>
                </div>
              )}
              <div className="flex justify-between font-bold">
                <dt>Total</dt>
                <dd data-testid="total">{formatCents(totals.total)}</dd>
              </div>
              <p className="text-xs text-sepia">Promo codes are applied on the next step.</p>
            </dl>
          )}

          <p role="status" aria-live="polite" className="min-h-5 text-sm text-circus">
            {state.status === 'error' ? state.message : ''}
          </p>

          <button
            type="submit"
            disabled={pending || totals.ticketCount === 0}
            className="tracked flex w-full items-center justify-center gap-2 rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-ember disabled:opacity-60"
          >
            {pending ? 'Holding your tickets…' : 'Continue to payment'} <ArrowIcon className="h-5 w-5" />
          </button>
          <p className="text-center text-xs text-sepia">Secure payment by Square. Tickets are held for a few minutes while you pay.</p>
        </>
      )}
    </form>
  )
}
