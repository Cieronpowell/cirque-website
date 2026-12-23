'use client'

import { useActionState, useEffect, useRef } from 'react'

import { unsubscribeAction } from '@/lib/actions'
import type { UnsubscribeState } from '@/lib/newsletter/unsubscribe'

/** Asks before unsubscribing: mail scanners open every link in an email, so opening it can't be enough. */
export function UnsubscribeForm({ token, email, alreadyOff }: { token: string; email: string; alreadyOff: boolean }) {
  const [state, action, pending] = useActionState<UnsubscribeState, FormData>(unsubscribeAction, { off: alreadyOff })
  const heading = useRef<HTMLHeadingElement>(null)

  // The button that had the focus now says something else, so move it to the outcome.
  useEffect(() => {
    if (state.changed) heading.current?.focus()
  }, [state])

  const rejoined = state.changed && !state.off
  return (
    <form action={action} aria-label="Mailing list">
      <h2 ref={heading} tabIndex={-1} className="font-display text-3xl leading-tight outline-none">
        {state.off ? "You're unsubscribed" : rejoined ? "You're back on the list" : 'Leaving the mailing list?'}
      </h2>
      <p className="mt-3">
        {state.off
          ? `We won't send newsletters to ${email}. Emails about tickets you buy still arrive.`
          : rejoined
            ? `Newsletters will go to ${email} again.`
            : `Newsletters to ${email} will stop. Emails about tickets you buy still arrive.`}
      </p>
      {state.off && <p className="mt-3">Changed your mind?</p>}
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="list" value={state.off ? 'join' : 'leave'} />
      <button
        type="submit"
        disabled={pending}
        className="tracked mt-6 w-full rounded-sm bg-circus px-5 py-3 text-sm font-bold text-cream hover:bg-flare disabled:opacity-60"
      >
        {state.off ? 'Put me back on the list' : 'Unsubscribe'}
      </button>
      <p role="status" className="mt-3 min-h-5 text-sm text-circus">
        {state.error}
      </p>
    </form>
  )
}
