'use client'

import { useActionState } from 'react'

import { subscribeAction } from '@/lib/actions'
import type { SubscribeState } from '@/lib/subscribe'
import { ArrowIcon } from './Icons'

export function NewsletterForm({
  source = 'homepage',
  withName = false,
}: {
  source?: 'homepage' | 'signup-page'
  withName?: boolean
}) {
  const [state, action, pending] = useActionState<SubscribeState, FormData>(subscribeAction, {
    status: 'idle',
  })

  return (
    <form action={action} className="w-full" aria-label="Newsletter signup">
      <input type="hidden" name="source" value={source} />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {withName && (
        <label className="mb-3 block">
          <span className="sr-only">Your name</span>
          <input
            name="name"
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
            placeholder="YOUR EMAIL"
            className="tracked w-full rounded-l-sm border-2 border-r-0 border-circus bg-cream/60 px-4 py-3 text-sm text-ink placeholder:text-ink/60"
          />
        </label>
        <button
          type="submit"
          disabled={pending}
          aria-label="Subscribe"
          className="rounded-r-sm bg-circus px-5 text-cream hover:bg-ember disabled:opacity-60"
        >
          <ArrowIcon className="h-5 w-5" />
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-5 text-sm ${state.status === 'error' ? 'text-circus' : 'text-sepia'}`}
      >
        {state.status !== 'idle' ? state.message : ''}
      </p>
    </form>
  )
}
