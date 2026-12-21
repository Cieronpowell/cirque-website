'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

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

type InstallPrompt = Event & { prompt: () => Promise<unknown> }

const noSubscription = () => () => {}

/** `navigator.standalone` only exists on iPhone and iPad: false in a browser, true in the app. */
const isIosBrowser = () => (navigator as Navigator & { standalone?: boolean }).standalone === false

/** How to put the scanner on the home screen. Shows nothing once it's running as an app. */
export function InstallTip() {
  const ios = useSyncExternalStore(noSubscription, isIosBrowser, () => false)
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)

  useEffect(() => {
    // Android and desktop Chrome can install from a button. iPhones have no such event.
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setPrompt(e as InstallPrompt)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (!ios && !prompt) return null
  return (
    <section aria-label="Install the app" className="mt-8 rounded-xl border border-neutral-700 p-4 text-base text-neutral-300">
      <h2 className="font-bold text-white">Put this on your home screen</h2>
      {prompt ? (
        <button
          type="button"
          className="mt-3 w-full rounded-xl border-2 border-white px-6 py-4 text-lg font-bold text-white"
          onClick={() => {
            void prompt.prompt()
            // The browser allows each prompt to be used once.
            setPrompt(null)
          }}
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
