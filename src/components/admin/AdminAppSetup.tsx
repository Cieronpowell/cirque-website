'use client'

import { useEffect, useState } from 'react'

import { useInstall } from '@/lib/useInstall'

/** After this long in the background, Home reloads when the app is opened again. */
const STALE_AFTER_MS = 30 * 60_000

const reloadPage = () => window.location.reload()

async function syncServiceWorker(on: boolean) {
  const workers = navigator.serviceWorker
  if (!workers) return
  // Scope is /admin only, so the public site and the door scanner are never affected.
  if (on) return void (await workers.register('/admin-sw.js', { scope: '/admin' }))
  const registered = await workers.getRegistration('/admin')
  if (registered && new URL(registered.scope).pathname === '/admin') await registered.unregister()
}

/** The browser side of the admin app, on every admin page. Switching the feature off undoes it. */
export function AdminAppSetup({ on, reload = reloadPage }: { on: boolean; reload?: () => void }) {
  // Chrome can offer to install on the login page, before Home and its button exist. This keeps it.
  useInstall()

  useEffect(() => {
    syncServiceWorker(on).catch(() => {
      // The admin works fine without it; only the "No connection" page is missing.
    })
  }, [on])

  useEffect(() => {
    if (!on) return
    let hiddenAt: number | null = null
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        return
      }
      const stale = hiddenAt !== null && Date.now() - hiddenAt >= STALE_AFTER_MS
      // An app has no reload button, so Home would show old sales. Only Home: a reload anywhere
      // else could throw away unsaved changes.
      if (stale && /^\/admin\/?$/.test(window.location.pathname)) reload()
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [on, reload])

  return null
}

const HIDDEN_KEY = 'cirque-admin-install-hidden'

// Some private windows refuse storage. Then the tip just comes back next time.
const wasHidden = () => {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1'
  } catch {
    return false
  }
}
const rememberHidden = () => {
  try {
    localStorage.setItem(HIDDEN_KEY, '1')
  } catch {}
}

/** On Home: how to install the admin. Shows nothing in the installed app, or after "Not now". */
export function InstallAdminTip() {
  const { iosSteps, install } = useInstall()
  const [hidden, setHidden] = useState(false)

  // Both are false while the server draws the page, so storage is only read in the browser.
  if ((!iosSteps && !install) || hidden || wasHidden()) return null
  return (
    <section aria-labelledby="home-install" className="cirque-home__section">
      <div className="cirque-home__install">
        <div>
          <h2 id="home-install">Use the admin as an app</h2>
          <p>
            {install
              ? 'It gets its own icon and opens in its own window.'
              : 'In Safari, tap Share (it may be behind the ••• button), then Add to Home Screen. Open it from there and log in once more.'}
          </p>
        </div>
        <div className="cirque-home__install-buttons">
          {install && (
            <button type="button" className="cirque-button" onClick={install}>
              Install app
            </button>
          )}
          <button
            type="button"
            className="cirque-button cirque-button--ghost"
            onClick={() => {
              rememberHidden()
              setHidden(true)
            }}
          >
            Not now
          </button>
        </div>
      </div>
    </section>
  )
}
