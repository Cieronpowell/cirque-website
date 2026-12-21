'use client'

import { useEffect, useSyncExternalStore } from 'react'

const KEY = 'cirque-motion'
const CHANGED = 'cirque-motion-changed'

function subscribe(update: () => void) {
  window.addEventListener(CHANGED, update)
  window.addEventListener('storage', update)
  return () => {
    window.removeEventListener(CHANGED, update)
    window.removeEventListener('storage', update)
  }
}

/** Private browsing can refuse storage; the choice then lasts until the page is reloaded. */
let fallback = false
function isPaused() {
  try {
    return localStorage.getItem(KEY) === 'paused'
  } catch {
    return fallback
  }
}

/**
 * Stops every moving part of the site (ticker, bulbs, curtains) and remembers the choice. Anything
 * that moves for more than five seconds needs a way to stop it (WCAG 2.2.2). Hidden when the
 * visitor's device already asks for less motion, because nothing moves then.
 */
export function MotionToggle({ className = '' }: { className?: string }) {
  const paused = useSyncExternalStore(subscribe, isPaused, () => false)

  useEffect(() => {
    document.documentElement.dataset.motion = paused ? 'paused' : 'on'
  }, [paused])

  return (
    <button
      type="button"
      className={`tracked min-h-6 text-xs motion-reduce:hidden ${className}`}
      onClick={() => {
        fallback = !paused
        try {
          localStorage.setItem(KEY, paused ? 'on' : 'paused')
        } catch {
          // Storage refused: `fallback` still holds the choice for this page.
        }
        window.dispatchEvent(new Event(CHANGED))
      }}
    >
      {paused ? 'Play motion' : 'Pause motion'}
    </button>
  )
}
