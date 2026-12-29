'use client'

import dynamic from 'next/dynamic'
import { useState, useSyncExternalStore, type ReactNode } from 'react'

import type { DamageEvent } from '@/lib/damage/events'

// Browser only: the 3D and physics code is big, and the server has no use for it.
const Game = dynamic(() => import('./Game').then((m) => m.Game), { ssr: false, loading: () => <Waiting /> })

function Waiting() {
  return (
    <div className="flex h-svh min-h-[34rem] items-center justify-center bg-ink">
      <p className="animate-twinkle font-display text-5xl text-cream md:text-8xl">The Cirque</p>
    </div>
  )
}

const LESS_MOTION = '(prefers-reduced-motion: reduce)'
const watch = (update: () => void) => {
  const q = window.matchMedia(LESS_MOTION)
  q.addEventListener('change', update)
  return () => q.removeEventListener('change', update)
}

/**
 * The breakable homepage. `children` is the normal top of the page, shown instead to anyone whose
 * device asks for less motion or can't draw 3D.
 */
export function Damage({ events, beat, children }: { events: DamageEvent[]; beat: number | null; children: ReactNode }) {
  const lessMotion = useSyncExternalStore(watch, () => window.matchMedia(LESS_MOTION).matches, () => false)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  if (failed || lessMotion) return children
  return (
    <>
      <h1 className="sr-only">The Cirque</h1>
      <Game key={round} events={events} beat={beat} onFail={() => setFailed(true)} onAgain={() => setRound((r) => r + 1)} />
    </>
  )
}
