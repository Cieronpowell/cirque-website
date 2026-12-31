'use client'

import { useActionState, useMemo, useState } from 'react'

import { buyTicketsAction, cancelCheckoutAction, type BuyState } from '@/lib/ticketing/actions'
import type { CardFormConfig } from '@/lib/ticketing/env'
import { formatCents } from '@/lib/ticketing/money'
import { computeTotals } from '@/lib/ticketing/pricing'
import { submitKeepingFields } from '@/lib/keepForm'
import { MAX_MEMBER_NAME } from '@/lib/crews/names'
import { AgreeToTerms } from '../AgreeToTerms'
import { ArrowIcon } from '../Icons'
import { CardPayment } from './CardPayment'

export type PickerTier = {
  id: string
  name: string
  description?: string | null
  /** cents */
  price: number
  remaining: number
  /** The most one person can buy; null = no limit. */
  maxPerBuyer?: number | null
  state: 'on-sale' | 'sold-out' | 'not-yet' | 'ended' | 'locked'
  salesStart?: string | null
}

type Props = {
  eventId: string
  tiers: PickerTier[]
  /** How cards are taken; null when online sales are off. */
  cardForm: CardFormConfig
  bookingFeePerTicket: number
  gstEnabled: boolean
  gstRate: number
  maxPerOrder: number
  refundPolicy: string
  /** Links to the Terms page, while it is switched on. */
  termsLink?: boolean
  /** The crew whose link they came through. */
  crew?: { code: string; name: string } | null
}

/** Read out to screen readers for greyed-out tiers, which show no text on screen. */
const UNAVAILABLE_LABEL: Record<PickerTier['state'], string> = {
  'on-sale': '',
  'sold-out': '',
  'not-yet': 'Not on sale yet',
  ended: 'Sales ended',
  locked: 'Not on sale yet',
}

const inputClass =
  'w-full rounded-sm border-2 border-circus bg-cream/60 px-3 py-2 text-ink placeholder:text-ink/50 aria-[invalid=true]:border-ember'

/**
 * Buying on the event page: pick tickets (step one), then pay by card right here (step two).
 * Going back from the card step gives the held tickets back and starts a fresh step one.
 */
export function TicketPicker(props: Props) {
  const [round, setRound] = useState(0)
  const [notice, setNotice] = useState('')
  const [buyer, setBuyer] = useState({ name: '', email: '' })
  const [qty, setQty] = useState<Record<string, number>>({})
  const [crewName, setCrewName] = useState('')
  return (
    <PickerSteps
      key={round}
      {...props}
      notice={notice}
      buyer={buyer}
      setBuyer={setBuyer}
      qty={qty}
      setQty={setQty}
      crewName={crewName}
      setCrewName={setCrewName}
      restart={(message) => {
        setNotice(message ?? '')
        setRound((r) => r + 1)
      }}
    />
  )
}

type StepProps = Props & {
  notice: string
  buyer: { name: string; email: string }
  setBuyer: (b: { name: string; email: string }) => void
  qty: Record<string, number>
  setQty: (q: Record<string, number>) => void
  crewName: string
  setCrewName: (name: string) => void
  restart: (message?: string) => void
}

function PickerSteps(props: StepProps) {
  const [state, action, pending] = useActionState<BuyState, FormData>(buyTicketsAction, { status: 'idle' })
  const { qty, setQty, buyer, setBuyer, crewName, setCrewName } = props
  const salesOpen = props.cardForm !== null
  // Ties the message under the form to the field it's about.
  const err = (field: string) =>
    state.status === 'error' && state.field === field ? { 'aria-invalid': true, 'aria-describedby': 'ticket-message' } : {}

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

  if (state.status === 'pay' && props.cardForm) {
    return (
      <CardPayment
        config={props.cardForm}
        token={state.token}
        orderNumber={state.orderNumber}
        total={state.total}
        expiresAt={state.expiresAt}
        buyer={buyer}
        onStartAgain={(message) => props.restart(message)}
        onChangeTickets={() => {
          // Give the held tickets back first, so the same email can check out again straight away.
          cancelCheckoutAction(state.token)
            .catch(() => undefined)
            .finally(() => props.restart())
        }}
      />
    )
  }

  return (
    <form action={action} onSubmit={submitKeepingFields(action)} className="space-y-4 px-7 py-5 md:px-8" aria-label="Buy tickets">
      <h2 className="rough font-display text-3xl text-circus">Tickets</h2>
      <input type="hidden" name="eventId" value={props.eventId} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      {props.crew && (
        <div data-testid="joining-crew" className="border-l-4 border-circus bg-paper/60 px-3 py-2 text-sm">
          <input type="hidden" name="crewCode" value={props.crew.code} />
          <p>
            You&apos;re joining <strong>{props.crew.name}</strong>.
          </p>
          <label className="mt-2 block">
            What the crew should call you (optional)
            <input
              name="crewName"
              maxLength={MAX_MEMBER_NAME}
              autoComplete="given-name"
              value={crewName}
              onChange={(e) => setCrewName(e.target.value)}
              className={inputClass}
            />
          </label>
          <p className="mt-1 text-xs text-sepia">Anyone with the crew link sees this name. Leave it empty to stay a mystery.</p>
        </div>
      )}

      <ul className="space-y-3">
        {props.tiers.map((t) => {
          const max = Math.min(t.remaining, props.maxPerOrder, t.maxPerBuyer ?? Infinity)
          return (
            <li
              key={t.id}
              className={`flex items-center justify-between gap-3 border-b border-sepia/30 pb-3 ${
                t.state === 'on-sale' ? '' : 'text-ink/75'
              }`}
              data-testid="tier"
              data-state={t.state}
            >
              <div>
                <p className="font-bold">{t.name}</p>
                {t.description && <p className={`text-sm ${t.state === 'on-sale' ? 'text-sepia' : ''}`}>{t.description}</p>}
                <p className={`text-sm ${t.state === 'sold-out' ? 'line-through' : ''}`}>
                  {formatCents(t.price)}
                  {UNAVAILABLE_LABEL[t.state] && <span className="sr-only"> · {UNAVAILABLE_LABEL[t.state]}</span>}
                </p>
                {t.maxPerBuyer && t.state !== 'sold-out' ? (
                  <p className="text-xs text-sepia">Limit {t.maxPerBuyer} per person</p>
                ) : null}
              </div>
              {t.state === 'sold-out' && (
                <span className="stamp shrink-0 -rotate-6 text-circus">Sold out</span>
              )}
              {t.state === 'on-sale' && salesOpen ? (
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

      {!salesOpen ? (
        <p className="text-sm text-sepia">Online sales open soon.</p>
      ) : !anyOnSale ? (
        <p className="text-sm text-sepia">No tickets on sale right now.</p>
      ) : (
        <>
          <div className="grid gap-3">
            <label className="block text-sm">
              Name
              <input
                name="name"
                required
                autoComplete="name"
                value={buyer.name}
                onChange={(e) => setBuyer({ ...buyer, name: e.target.value })}
                {...err('name')}
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              Email (tickets are sent here)
              <input
                name="email"
                type="email"
                required
                autoComplete="email"
                value={buyer.email}
                onChange={(e) => setBuyer({ ...buyer, email: e.target.value })}
                {...err('email')}
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              Promo code (optional)
              <input name="promoCode" autoCapitalize="characters" {...err('promoCode')} className={inputClass} />
            </label>
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="acceptPolicy" required className="mt-1" {...err('acceptPolicy')} />
            <span>
              {props.termsLink ? <AgreeToTerms /> : 'I agree: '}
              <em>{props.refundPolicy}</em>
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
            </dl>
          )}
          {totals.ticketCount > 0 && (
            <p className="text-xs text-sepia">Promo codes are applied on the next step, before you pay.</p>
          )}

          <p id="ticket-message" role="status" aria-live="polite" className="min-h-5 text-sm text-circus">
            {state.status === 'error' ? state.message : props.notice}
          </p>

          <button
            type="submit"
            disabled={pending || totals.ticketCount === 0}
            className="tracked flex w-full items-center justify-center gap-2 rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-flare disabled:opacity-70"
          >
            {pending ? 'Holding your tickets…' : 'Continue to payment'} <ArrowIcon className="h-5 w-5" />
          </button>
          <p className="text-center text-xs text-sepia">You pay by card on the next step. Tickets are held for a few minutes while you do.</p>
        </>
      )}
    </form>
  )
}
