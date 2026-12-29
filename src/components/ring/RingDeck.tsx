'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { STYLE_NAMES } from '@/lib/ring/score'
import { conductor } from './conductor'
import { SpeakerIcon } from './SoundButton'
import { useConductor } from './useConductor'

/** The bar's sixteen steps as a row of bulbs, lit in time. Decoration, so it is drawn outside React. */
function Steps() {
  const row = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let frame = 0
    let shown = -1
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const still = document.documentElement.dataset.motion === 'paused' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const step = still ? -1 : conductor.beat().step
      if (step === shown || !row.current) return
      ;(row.current.children[shown] as HTMLElement | undefined)?.style.setProperty('opacity', '')
      ;(row.current.children[step] as HTMLElement | undefined)?.style.setProperty('opacity', '1')
      shown = step
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <span ref={row} aria-hidden className="mt-1.5 flex max-w-64 gap-1">
      {Array.from({ length: 16 }, (_, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full bg-bulb ${i % 4 ? 'opacity-20' : 'opacity-45'}`} />
      ))}
    </span>
  )
}

/** Pinned to the bottom: what's playing, the sound switch and that night's tickets. */
export function RingDeck() {
  const { sound, opening, night } = useConductor()
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const look = () => setScrolled(window.scrollY > window.innerHeight * 0.5)
    look()
    window.addEventListener('scroll', look, { passive: true })
    return () => window.removeEventListener('scroll', look)
  }, [])
  if (!night || !(scrolled || sound)) return null
  return (
    <aside
      aria-label="Now playing"
      data-testid="ring-deck"
      data-ring-deck
      className="fixed inset-x-0 bottom-0 z-[45] flex items-center gap-3 border-t border-cream/20 bg-ink/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-cream md:gap-5 md:px-6"
    >
      <button
        type="button"
        aria-label={sound ? 'Turn sound off' : 'Turn sound on'}
        disabled={opening}
        onClick={() => (sound ? conductor.close() : void conductor.open())}
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${sound ? 'bg-circus' : 'bg-cream text-stub-ink'}`}
      >
        <SpeakerIcon on={sound} className="h-6 w-6" />
      </button>
      <div data-deck-extra className="min-w-0 flex-1 md:flex md:items-center md:gap-8">
        <div className="min-w-0">
          <p className="truncate font-bold leading-tight">{night.title}</p>
          <p className="truncate text-xs text-dust">
            {STYLE_NAMES[night.score.style]}, {night.score.bpm} BPM
          </p>
        </div>
        <div className="md:w-64">
          <Steps />
        </div>
      </div>
      {night.href && (
        <Link data-deck-extra href={`${night.href}#tickets`} className="tracked shrink-0 bg-circus px-4 py-3.5 text-xs font-bold text-cream hover:bg-flare">
          Tickets
        </Link>
      )}
    </aside>
  )
}
