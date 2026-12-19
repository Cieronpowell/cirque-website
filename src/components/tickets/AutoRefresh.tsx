'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Reloads the server page every few seconds while a payment is being confirmed. */
export function AutoRefresh({ everyMs = 3000, maxTimes = 40 }: { everyMs?: number; maxTimes?: number }) {
  const router = useRouter()
  useEffect(() => {
    let n = 0
    const id = setInterval(() => {
      if (++n > maxTimes) return clearInterval(id)
      router.refresh()
    }, everyMs)
    return () => clearInterval(id)
  }, [router, everyMs, maxTimes])
  return null
}
