'use client'

import Link from 'next/link'
import { useActionState, useEffect, useRef } from 'react'

import { unsubscribeAction } from '@/lib/actions'
import type { UnsubscribeState } from '@/lib/newsletter/unsubscribe'

/** Asks before unsubscribing: mail scanners open every link in an email, so opening it can't be enough. */
export function UnsubscribeForm({ token, email, alreadyOff }: { token: string; email: string; alreadyOff: boolean }) {
  const [state, action, pending] = useActionState<UnsubscribeState, FormData>(unsubscribeAction, { status: 'idle' })
  const doneHeading = useRef<HTMLHeadingElement>(null)

  // The button that had the focus is gone, so move it to the outcome.
  useEffect(() => {
    if (state.status === 'done') doneHeading.current?.focus()
  }, [state])

  if (alreadyOff || state.status === 'done') {
    return (
      <>
        <h2 ref={doneHeading} tabIndex={-1} className="font-display text-3xl leading-tight outline-none">
          You&apos;re unsubscribed
        </h2>
        <p className="mt-3">We won&apos;t send newsletters to {email} any more. Emails about tickets you buy still arrive.</p>
        <p className="mt-3">
          Changed your mind?{' '}
          <Link href="/signup" className="underline">
            Sign up again
          </Link>
        </p>
      </>
    )
  }
  return (
    <form action={action} aria-label="Unsubscribe">
      <h2 className="font-display text-3xl leading-tight">Leaving the mailing list?</h2>
      <p className="mt-3">Newsletters to {email} will stop. Emails about tickets you buy still arrive.</p>
      <input type="hidden" name="token" value={token} />
      <button
        type="submit"
        disabled={pending}
        className="tracked mt-6 w-full rounded-sm bg-circus px-5 py-3 text-sm font-bold text-cream hover:bg-flare disabled:opacity-60"
      >
        Unsubscribe
      </button>
      <p role="status" className="mt-3 min-h-5 text-sm text-circus">
        {state.status === 'error' ? state.message : ''}
      </p>
    </form>
  )
}
