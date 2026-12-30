'use client'

import { useRouter } from 'next/navigation'
import { useActionState, useState } from 'react'

import { submitKeepingFields } from '@/lib/keepForm'
import { buyOfferedAction } from '@/lib/passOn/actions'
import { cancelCheckoutAction, type BuyState } from '@/lib/ticketing/actions'
import type { CardFormConfig } from '@/lib/ticketing/env'
import { formatCents } from '@/lib/ticketing/money'
import { AgreeToTerms } from '../AgreeToTerms'
import { CardPayment } from '../tickets/CardPayment'

type Props = {
  token: string
  /** The night, on the summary. */
  title: string
  tier: string
  /** When it goes to the next person, in words. */
  until: string
  /** cents */
  price: number
  bookingFee: number
  gst: number
  total: number
  buyer: { name: string; email: string }
  cardForm: CardFormConfig
  refundPolicy: string
  /** Links to the Terms page, while it is switched on. */
  termsLink: boolean
}

const LABELS = { region: 'Pay for your ticket', held: 'Ticket', again: 'Start again', change: 'Go back' }

/** Buying the ticket saved for someone on the waitlist: agree to the policy, then the same card form as any other order. */
export function OfferedTicket(props: Props) {
  const [round, setRound] = useState(0)
  const [notice, setNotice] = useState('')
  return (
    <Steps
      key={round}
      {...props}
      notice={notice}
      restart={(message) => {
        setNotice(message ?? '')
        setRound((r) => r + 1)
      }}
    />
  )
}

function Steps(props: Props & { notice: string; restart: (message?: string) => void }) {
  const router = useRouter()
  const [state, action, pending] = useActionState<BuyState, FormData>(buyOfferedAction, { status: 'idle' })
  const restart = (message?: string) => {
    props.restart(message)
    // The ticket may have gone to the next person meanwhile.
    router.refresh()
  }

  if (state.status === 'pay' && props.cardForm) {
    return (
      <CardPayment
        config={props.cardForm}
        token={state.token}
        orderNumber={state.orderNumber}
        total={state.total}
        expiresAt={state.expiresAt}
        buyer={props.buyer}
        labels={LABELS}
        onStartAgain={(message) => restart(message && 'Your time to pay ran out. Please start again.')}
        onChangeTickets={() => {
          cancelCheckoutAction(state.token)
            .catch(() => undefined)
            .finally(() => restart())
        }}
      />
    )
  }

  const row = (label: string, cents: number) => (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd>{formatCents(cents)}</dd>
    </div>
  )
  return (
    <form action={action} onSubmit={submitKeepingFields(action)} className="space-y-4 px-7 py-6 md:px-8" aria-label="Buy your ticket">
      <h2 className="rough font-display text-3xl text-circus">A ticket came up</h2>
      <p>
        It&apos;s saved for you until <strong>{props.until}</strong>. After that it goes to the next person in line.
      </p>
      <input type="hidden" name="token" value={props.token} />
      <dl className="space-y-1 text-sm" aria-label="Order summary">
        {row(`${props.title}, ${props.tier}`, props.price)}
        {props.bookingFee > 0 && row('Booking fee', props.bookingFee)}
        {props.gst > 0 && row('GST', props.gst)}
        <div className="flex justify-between font-bold">
          <dt>Total</dt>
          <dd data-testid="total">{formatCents(props.total)}</dd>
        </div>
      </dl>
      {props.cardForm ? (
        <>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="acceptPolicy"
              required
              className="mt-1"
              {...(state.status === 'error' && state.field === 'acceptPolicy' ? { 'aria-invalid': true, 'aria-describedby': 'offer-message' } : {})}
            />
            <span>
              {props.termsLink ? <AgreeToTerms /> : 'I agree: '}
              <em>{props.refundPolicy}</em>
            </span>
          </label>
          <p id="offer-message" role="status" aria-live="polite" className="min-h-5 text-sm text-circus">
            {state.status === 'error' ? state.message : props.notice}
          </p>
          <button
            type="submit"
            disabled={pending}
            className="tracked w-full rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-flare disabled:opacity-70"
          >
            {pending ? 'One moment…' : 'Continue to payment'}
          </button>
        </>
      ) : (
        <p className="text-sm text-sepia">Online sales open soon.</p>
      )}
    </form>
  )
}
