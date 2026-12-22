'use client'

import { useEffect } from 'react'

import { useInstall } from '@/lib/useInstall'

/** After this long in the background, the door page reloads when it's opened again. */
const STALE_AFTER_MS = 30 * 60_000

const reloadPage = () => window.location.reload()

/**
 * Makes the door scanner work as an app: registers its service worker, and reloads after a long
 * time in the background. A home screen app has no reload button and the phone can keep it frozen
 * for days, so without this it would reopen on last week's event.
 */
export function DoorApp({ reload = reloadPage }: { reload?: () => void }) {
  useEffect(() => {
    // Scope is /door only, so the public site and the admin are never affected.
    navigator.serviceWorker?.register('/door-sw.js', { scope: '/door' }).catch(() => {
      // The scanner works fine without it; only the "No connection" page is missing.
    })
  }, [])

  useEffect(() => {
    let hiddenAt: number | null = null
    const onChange = () => {
      if (document.visibilityState === 'hidden') hiddenAt = Date.now()
      else if (hiddenAt !== null && Date.now() - hiddenAt >= STALE_AFTER_MS) reload()
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [reload])

  return null
}

/** How to put the scanner on the home screen. Shows nothing once it's running as an app. */
export function InstallTip() {
  const { iosSteps, install } = useInstall()
  if (!iosSteps && !install) return null
  return (
    <section aria-label="Install the app" className="mt-8 rounded-xl border border-neutral-700 p-4 text-base text-neutral-300">
      <h2 className="font-bold text-white">Put this on your home screen</h2>
      {install ? (
        <button
          type="button"
          className="mt-3 w-full rounded-xl border-2 border-white px-6 py-4 text-lg font-bold text-white"
          onClick={install}
        >
          Install app
        </button>
      ) : (
        <p className="mt-1">
          In Safari, tap Share (it may be behind the ••• button), then Add to Home Screen. Open it from there and log in
          once more.
        </p>
      )}
    </section>
  )
}
