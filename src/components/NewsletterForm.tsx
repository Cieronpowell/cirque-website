'use client'

import Link from '@/components/SiteLink'
import { useActionState, useEffect, useId, useRef } from 'react'

import { subscribeAction } from '@/lib/actions'
import type { SubscribeState } from '@/lib/subscribe'
import { submitKeepingFields } from '@/lib/keepForm'
import { ArrowIcon } from './Icons'

export function NewsletterForm({
  source = 'homepage',
  withName = false,
  privacyLink = false,
}: {
  source?: 'homepage' | 'signup-page'
  withName?: boolean
  /** Links to the Privacy page, while it is switched on. */
  privacyLink?: boolean
}) {
  const [state, action, pending] = useActionState<SubscribeState, FormData>(subscribeAction, {
    status: 'idle',
  })
  const messageId = useId()
  const form = useRef<HTMLFormElement>(null)
  const failed = state.status === 'error'

  // Keep what was typed after an error; clear it once they're signed up.
  useEffect(() => {
    if (state.status === 'success') form.current?.reset()
  }, [state])

  return (
    <form ref={form} action={action} onSubmit={submitKeepingFields(action)} className="w-full" aria-label="Newsletter signup">
      <input type="hidden" name="source" value={source} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {withName && (
        <label className="mb-3 block">
          <span className="sr-only">Your name</span>
          <input
            name="name"
            autoComplete="name"
            placeholder="YOUR NAME"
            className="tracked w-full rounded-sm border-2 border-circus bg-cream/60 px-4 py-3 text-sm text-ink placeholder:text-ink/60"
          />
        </label>
      )}
      <div className="flex">
        <label className="flex-1">
          <span className="sr-only">Your email</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            aria-invalid={failed || undefined}
            aria-describedby={failed ? messageId : undefined}
            placeholder="YOUR EMAIL"
            className="tracked w-full rounded-l-sm border-2 border-r-0 border-circus bg-cream/60 px-4 py-3 text-sm text-ink placeholder:text-ink/60"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          aria-label="Subscribe"
          className="rounded-r-sm bg-circus px-5 text-cream hover:bg-flare disabled:opacity-60"
        >
          <ArrowIcon className="h-5 w-5" />
        </button>
      </div>
      <p
        id={messageId}
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-5 text-sm ${state.status === 'error' ? 'text-circus' : 'text-sepia'}`}
      >
        {state.status !== 'idle' ? state.message : ''}
      </p>
      {privacyLink && (
        <p className="mt-1 text-xs text-sepia">
          We only use your email for news from the Cirque. See our{' '}
          <Link href="/privacy" className="underline">
            privacy page
          </Link>
          .
        </p>
      )}
    </form>
  )
}
