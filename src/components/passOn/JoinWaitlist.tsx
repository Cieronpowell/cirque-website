'use client'

import { useActionState, useEffect, useRef } from 'react'

import { submitKeepingFields } from '@/lib/keepForm'
import { joinWaitlistAction, type JoinState } from '@/lib/passOn/actions'
import { CheckJunk } from '../CheckJunk'

const inputClass =
  'w-full rounded-sm border-2 border-circus bg-cream/60 px-3 py-2 text-ink placeholder:text-ink/50 aria-[invalid=true]:border-ember'

/** On a sold-out night's page: leave a name and email to be offered the next ticket someone passes on. */
export function JoinWaitlist({ eventId }: { eventId: string }) {
  const [state, action, pending] = useActionState<JoinState, FormData>(joinWaitlistAction, { status: 'idle' })
  const heading = useRef<HTMLHeadingElement>(null)
  const joined = state.status === 'joined'

  // The button that was pressed is gone, so move keyboard and screen reader users to the outcome.
  useEffect(() => {
    if (joined) heading.current?.focus()
  }, [joined])

  const err = (field: string) =>
    state.status === 'error' && state.field === field ? { 'aria-invalid': true, 'aria-describedby': 'waitlist-message' } : {}

  if (joined) {
    return (
      <div className="space-y-3 px-7 py-5 md:px-8">
        <h2 ref={heading} tabIndex={-1} className="rough font-display text-3xl text-circus outline-none">
          You&apos;re on the list
        </h2>
        <p>We&apos;ve emailed you a link to your place in line. If a ticket comes up for you, we&apos;ll email you again.</p>
        <p className="text-sm">
          <CheckJunk />
        </p>
      </div>
    )
  }
  return (
    <form action={action} onSubmit={submitKeepingFields(action)} className="space-y-4 px-7 py-5 md:px-8" aria-label="Join the waitlist">
      <h2 className="rough font-display text-3xl text-circus">Join the waitlist</h2>
      <p className="text-sm">When someone can&apos;t make it, the next person in line gets to buy their ticket, at the normal price. You don&apos;t pay anything now.</p>
      <input type="hidden" name="eventId" value={eventId} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <label className="block text-sm">
        Name
        <input name="name" required autoComplete="name" {...err('name')} className={inputClass} />
      </label>
      <label className="block text-sm">
        Email
        <input name="email" type="email" required autoComplete="email" {...err('email')} className={inputClass} />
      </label>
      <p id="waitlist-message" role="status" aria-live="polite" className="min-h-5 text-sm text-circus">
        {state.status === 'error' ? state.message : ''}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="tracked w-full rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-flare disabled:opacity-70"
      >
        {pending ? 'Joining…' : 'Join the waitlist'}
      </button>
      <p className="text-center text-xs text-sepia">One ticket each. Friends join with their own email.</p>
    </form>
  )
}
