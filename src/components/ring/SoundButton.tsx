'use client'

import { conductor } from './conductor'
import { useConductor } from './useConductor'

export function SpeakerIcon({ on, className = '' }: { on: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      {on ? <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
    </svg>
  )
}

/** The big button that lets the sound in. Browsers only allow sound after a tap, so it is an invitation. */
export function SoundButton({ closed, className = '' }: { closed: string; className?: string }) {
  const { sound, opening } = useConductor()
  return (
    <button
      type="button"
      aria-pressed={sound}
      disabled={opening}
      onClick={() => (sound ? conductor.close() : void conductor.open())}
      className={`tracked inline-flex min-h-14 items-center justify-center gap-3 px-7 text-sm font-bold transition-colors ${
        sound ? 'border border-cream/50 bg-ink/70 text-cream' : 'bg-cream text-stub-ink hover:bg-white'
      } ${className}`}
    >
      <SpeakerIcon on={sound} className="h-6 w-6 shrink-0" />
      {sound ? 'Sound off' : closed}
    </button>
  )
}

/** Tells the visitor what else the ring does, once there is something to hear. */
export function SoundHint() {
  const { sound } = useConductor()
  return sound ? <p className="text-cream">Drag across the ring to bend the sound.</p> : null
}
