'use client'

import Link from '@/components/SiteLink'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { conductor } from './conductor'
import { hasScenes, watchScenes } from './scenes'
import { useNight } from './useNight'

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

/**
 * Pinned to the bottom once the visitor scrolls: the night on show and a way to its tickets. Only on
 * pages with a ring, so it never covers the merch cart or a checkout.
 */
export function RingDeck() {
  const night = useNight()
  const ring = useSyncExternalStore(watchScenes, hasScenes, () => false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const look = () => setScrolled(window.scrollY > window.innerHeight * 0.5)
    look()
    window.addEventListener('scroll', look, { passive: true })
    return () => window.removeEventListener('scroll', look)
  }, [])
  if (!night?.href || !scrolled || !ring) return null
  return (
    <aside
      aria-label="This night"
      data-testid="ring-deck"
      data-ring-deck
      className="fixed inset-x-0 bottom-0 z-[45] flex items-center gap-3 border-t border-cream/20 bg-ink/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-cream md:gap-5 md:px-6"
    >
      <div className="min-w-0 flex-1 md:flex md:items-center md:gap-8">
        <p className="truncate font-bold leading-tight">{night.title}</p>
        <div className="md:w-64">
          <Steps />
        </div>
      </div>
      <Link href={`${night.href}#tickets`} className="tracked shrink-0 bg-circus px-4 py-3.5 text-xs font-bold text-cream hover:bg-flare">
        Tickets
      </Link>
    </aside>
  )
}
