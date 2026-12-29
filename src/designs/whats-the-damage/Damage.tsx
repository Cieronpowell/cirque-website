'use client'

import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'

import { beatFrom } from './lib/bill'
import type { DamageEvent } from './lib/events'

// Browser only: the 3D and physics code is big, and the server has no use for it.
const Game = dynamic(() => import('./Game').then((m) => m.Game, () => NotLoaded), { ssr: false, loading: () => <Waiting /> })

/** Stands in for the game when its code can't be downloaded, such as on a bad connection. */
function NotLoaded({ onFail }: { onFail: () => void }) {
  useEffect(() => onFail(), [onFail])
  return <Waiting />
}

function Waiting() {
  return (
    <div className="flex h-svh min-h-[34rem] items-center justify-center bg-ink">
      <p className="animate-twinkle font-display text-5xl text-cream md:text-8xl">The Cirque</p>
    </div>
  )
}

/** The breakable top of the homepage. `children` is the usual one, shown instead where the game can't load or be drawn. */
export function Damage({ events, children }: { events: DamageEvent[]; children: ReactNode }) {
  // A friend's total to beat, from the link they shared.
  const beat = beatFrom(useSearchParams().get('beat') ?? undefined)
  const [failed, setFailed] = useState(false)
  const [round, setRound] = useState(0)
  if (failed) return children
  return (
    <>
      <h1 className="sr-only">The Cirque</h1>
      <Game key={round} events={events} beat={beat} onFail={() => setFailed(true)} onAgain={() => setRound((r) => r + 1)} />
    </>
  )
}
