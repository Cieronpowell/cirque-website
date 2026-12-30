'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'

import { changePlaceAction } from '@/lib/passOn/actions'

/** Leaves the waitlist, or goes back to the end of the line. */
export function ChangePlace({ token, to }: { token: string; to: 'leave' | 'rejoin' }) {
  const router = useRouter()
  const [message, setMessage] = useState('')
  const [busy, start] = useTransition()
  const go = () =>
    start(async () => {
      const res = await changePlaceAction(token, to).catch(() => ({ ok: false as const, error: 'Something went wrong. Please try again.' }))
      setMessage(res.ok ? '' : res.error)
      router.refresh()
    })
  return (
    <div>
      <button
        type="button"
        onClick={go}
        disabled={busy}
        className={
          to === 'leave'
            ? 'inline-flex min-h-11 items-center text-sm font-bold text-circus underline underline-offset-4 hover:no-underline disabled:opacity-60'
            : 'tracked w-full rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-flare disabled:opacity-70'
        }
      >
        {busy ? 'One moment…' : to === 'leave' ? 'Leave the waitlist' : 'Get back in line'}
      </button>
      <p role="status" aria-live="polite" className="text-sm text-circus">
        {message}
      </p>
    </div>
  )
}
