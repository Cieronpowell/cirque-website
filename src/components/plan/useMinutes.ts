'use client'

import { useEffect, useState } from 'react'

/**
 * Minutes since the event started, kept up to date. Null until the page is running in the browser,
 * so the server and browser never disagree about the time.
 */
export function useMinutesSince(iso: string, everyMs = 5000): number | null {
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setAt((Date.now() - Date.parse(iso)) / 60_000)
    tick()
    const id = setInterval(tick, everyMs)
    return () => clearInterval(id)
  }, [iso, everyMs])
  return at
}
