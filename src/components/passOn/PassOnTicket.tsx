'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'

import { putUpTicketAction, takeBackTicketAction } from '@/lib/passOn/actions'
import type { ChangeResult, TicketPassOn } from '@/lib/passOn/waitlist'
import { formatCents } from '@/lib/ticketing/money'

type Props = TicketPassOn & {
  orderToken: string
  ticketId: string
  /** e.g. "ticket 2", so screen readers can tell the buttons apart. */
  label: string
}

const linkButton = 'inline-flex min-h-11 items-center font-bold text-circus underline underline-offset-4 hover:no-underline disabled:opacity-60'

/** Under a ticket on its order page: put it up for the next person on the waitlist, or take it back. */
export function PassOnTicket({ orderToken, ticketId, label, state, payback, fee }: Props) {
  const router = useRouter()
  const [asking, setAsking] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()
  const panel = useRef<HTMLDivElement>(null)

  // The button that was pressed is gone, so move keyboard and screen reader users to what replaced it.
  useEffect(() => {
    if (asking) panel.current?.focus()
  }, [asking])

  const run = (action: () => Promise<ChangeResult>) =>
    start(async () => {
      setMessage('')
      const res = await action().catch((): ChangeResult => ({ ok: false, error: 'Something went wrong. Please try again.' }))
      if (!res.ok) setMessage(res.error)
      else setAsking(false)
      router.refresh()
    })

  return (
    <div className="mt-3 border-t-2 border-dashed border-stub-ink/30 pt-3 text-sm" data-testid="pass-on" data-state={state}>
      {state === 'can' && !asking && (
        <button type="button" onClick={() => setAsking(true)} className={linkButton} aria-label={`Can't make it? Pass it on (${label})`}>
          Can&apos;t make it? Pass it on
        </button>
      )}
      {state === 'can' && asking && (
        <div ref={panel} tabIndex={-1} role="group" aria-label={`Pass on ${label}`} className="space-y-3 text-left outline-none">
          <p>We&apos;ll offer it to the next person on the waitlist, at the price on the ticket.</p>
          <p>
            Once they&apos;ve paid, <strong>{formatCents(payback)}</strong> goes back to your card and this code stops working.
            {fee > 0 && ` ${formatCents(fee)} is kept for the card fee.`}
          </p>
          <p>Until then the ticket is still yours. If nobody buys it, there&apos;s no refund.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => putUpTicketAction(orderToken, ticketId))}
            className="tracked w-full bg-circus px-3 py-3 text-xs font-bold text-cream hover:bg-flare disabled:opacity-60"
          >
            {busy ? 'One moment…' : 'Pass it on'}
          </button>
          <button type="button" disabled={busy} onClick={() => setAsking(false)} className={`${linkButton} w-full justify-center`}>
            Keep it
          </button>
        </div>
      )}
      {state === 'up' && (
        <>
          <p className="font-bold">Up for the next person in line</p>
          <p>It still works until someone buys it. Then {formatCents(payback)} goes back to your card.</p>
          <button type="button" disabled={busy} onClick={() => run(() => takeBackTicketAction(orderToken, ticketId))} className={linkButton} aria-label={`Take it back (${label})`}>
            {busy ? 'One moment…' : 'Take it back'}
          </button>
        </>
      )}
      {state === 'buying' && <p className="font-bold">Someone is paying for this ticket right now.</p>}
      <p role="status" aria-live="polite" className="text-circus">
        {message}
      </p>
    </div>
  )
}
