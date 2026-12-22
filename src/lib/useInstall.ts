'use client'

import { useSyncExternalStore } from 'react'

type InstallPrompt = Event & { prompt: () => Promise<unknown> }

// Android and desktop Chrome offer the prompt once per page load, often before the part of the
// page that shows the button exists, so it is kept here while anything is listening.
let saved: InstallPrompt | null = null
const listeners = new Set<() => void>()

function save(next: InstallPrompt | null) {
  saved = next
  listeners.forEach((l) => l())
}

const onPrompt = (e: Event) => {
  e.preventDefault()
  save(e as InstallPrompt)
}
const onInstalled = () => save(null)

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size > 0) return
    window.removeEventListener('beforeinstallprompt', onPrompt)
    window.removeEventListener('appinstalled', onInstalled)
    saved = null
  }
}

/** `navigator.standalone` only exists on iPhone and iPad: false in a browser, true in the app. */
const isIosBrowser = () => (navigator as Navigator & { standalone?: boolean }).standalone === false

/**
 * How this device can install the page as an app. `iosSteps`: an iPhone or iPad browser, where the
 * person does it from the Share menu. `install`: opens the browser's own prompt, where it has one.
 * Neither once it's running as an app.
 */
export function useInstall(): { iosSteps: boolean; install: (() => void) | null } {
  const iosSteps = useSyncExternalStore(subscribe, isIosBrowser, () => false)
  const prompt = useSyncExternalStore(subscribe, () => saved, () => null)
  return {
    iosSteps,
    install: prompt
      ? () => {
          void prompt.prompt()
          // The browser allows each prompt to be used once.
          save(null)
        }
      : null,
  }
}
