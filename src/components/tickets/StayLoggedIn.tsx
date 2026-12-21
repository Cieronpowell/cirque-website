'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Logins last 2 hours (Payload's default), so this leaves several tries before one runs out. */
const RENEW_EVERY_MS = 30 * 60_000

/**
 * Keeps door staff logged in while the scanner is open: renews the login straight away, every 30
 * minutes, and on return from the background. A phone left closed for 2 hours is still logged out.
 */
export function StayLoggedIn() {
  const router = useRouter()

  useEffect(() => {
    let renewedAt = 0
    let busy = false

    const renew = async () => {
      if (busy || Date.now() - renewedAt < RENEW_EVERY_MS) return
      busy = true
      const res = await fetch('/api/users/refresh-token', { method: 'POST', credentials: 'include' }).catch(() => null)
      busy = false
      if (res?.ok) renewedAt = Date.now()
      // The login already ran out: show the login form now, not at the next ticket.
      else if (res?.status === 401 || res?.status === 403) router.refresh()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void renew()
    }

    void renew()
    // Checked every minute, so a renewal that failed for lack of signal is soon tried again.
    const timer = setInterval(() => void renew(), 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [router])

  return null
}
