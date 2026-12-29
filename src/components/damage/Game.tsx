'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { billAmount, NO_DAMAGE, runningTotal, type Stage } from '@/lib/damage/bill'
import type { DamageEvent } from '@/lib/damage/events'
import { Bill } from './Bill'
import { Sound } from './sound'
import { DamageStage, type StageState } from './stage'

const LINES: Record<Stage, { title: string; how: string }> = {
  sign: { title: 'There’s a party behind this wall', how: 'Pull the ball back and let go' },
  cases: { title: 'Break the glass', how: 'See who’s playing' },
  wall: { title: 'One wall left', how: 'Hit it hard' },
  inside: { title: 'You’re in', how: '' },
}

export function Game({ events, beat, onFail, onAgain }: { events: DamageEvent[]; beat: number | null; onFail: () => void; onAgain: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<DamageStage | null>(null)
  const [sound] = useState(() => new Sound())
  const [loud, setLoud] = useState(false)
  const [ready, setReady] = useState(false)
  const [turned, setTurned] = useState(0)
  const [state, setState] = useState<StageState>({ stage: 'sign', damage: NO_DAMAGE, posters: [], aiming: false })
  const [billed, setBilled] = useState(false)

  useEffect(() => {
    const el = canvas.current!
    let live: DamageStage | null = null
    let left = false
    let seen = true
    const go = () => (seen && !document.hidden ? live?.play() : live?.pause())
    const calm = () => {
      if (live) live.calm = document.documentElement.dataset.motion === 'paused'
    }
    const watchers: (() => void)[] = []
    DamageStage.create(el, events, sound, setState, onFail, () => left)
      .then((made) => {
        if (!made) return
        if (left) return made.dispose()
        live = stage.current = made
        // Lets the screenshots and tests step through a swing frame by frame.
        if (process.env.NODE_ENV !== 'production') Object.assign(window, { damageStage: made })
        calm()
        setReady(true)
        const size = new ResizeObserver(() => (DamageStage.isTall(el) === made.tall ? made.resize() : setTurned((n) => n + 1)))
        size.observe(el)
        const view = new IntersectionObserver(([e]) => {
          seen = e.isIntersecting
          go()
        })
        view.observe(el)
        const motion = new MutationObserver(calm)
        motion.observe(document.documentElement, { attributeFilter: ['data-motion'] })
        document.addEventListener('visibilitychange', go)
        watchers.push(() => size.disconnect(), () => view.disconnect(), () => motion.disconnect(), () => document.removeEventListener('visibilitychange', go))
      })
      .catch((e) => {
        console.error('The breakable sign could not start', e)
        if (!left) onFail()
      })

    // A finger on the ball pulls it; a finger anywhere else scrolls the page as usual.
    const hold = (e: TouchEvent) => {
      const t = e.touches[0]
      if (e.touches.length === 1 && live?.onBall(t.clientX, t.clientY)) e.preventDefault()
    }
    el.addEventListener('touchstart', hold, { passive: false })
    return () => {
      left = true
      el.removeEventListener('touchstart', hold)
      watchers.forEach((stop) => stop())
      live?.dispose()
      stage.current = null
    }
    // Only a turned phone rebuilds the room; new props mean a new page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turned])

  useEffect(() => () => sound.stop(), [sound])

  // Let the wall fall and the room open up before the bill arrives.
  const inside = state.stage === 'inside'
  useEffect(() => {
    if (!inside) return
    const t = setTimeout(() => setBilled(true), 3200)
    return () => clearTimeout(t)
  }, [inside])

  const line = LINES[state.stage]
  const total = runningTotal(state.damage)
  const untouched = state.stage === 'sign' && !state.damage.swings

  return (
    <section aria-label="Break into the party" className="relative h-svh min-h-[34rem] select-none overflow-hidden bg-ink">
      {/* A new canvas for each build: a canvas keeps its first WebGL context for life. */}
      <canvas
        key={turned}
        ref={canvas}
        aria-hidden
        className={`absolute inset-0 h-full w-full touch-pan-y transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'} ${inside ? '' : 'cursor-crosshair'}`}
        onPointerDown={(e) => stage.current?.pointerDown(e.nativeEvent)}
        onPointerMove={(e) => stage.current?.pointerMove(e.nativeEvent)}
        onPointerUp={(e) => stage.current?.pointerUp(e.nativeEvent)}
        onPointerCancel={() => stage.current?.pointerCancel()}
      />

      {state.posters.map(({ index, ...box }) => (
        <Link key={index} href={events[index].href} style={box} className="absolute z-10 flex items-end justify-end p-3 md:p-4">
          <span className="sr-only">{events[index].title}: </span>
          <span className="tracked bg-cream px-3 py-2 text-xs font-bold text-stub-ink shadow-lg">Tickets →</span>
        </Link>
      ))}

      {!inside && (
        <div className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-ink via-ink/60 to-transparent px-4 pb-3 pt-10 transition-opacity md:px-10 md:pb-7 ${state.aiming ? 'opacity-0' : ''}`}>
          <div className="mx-auto max-w-6xl md:flex md:items-end md:justify-between md:gap-4">
            <div>
              {total > 0 && (
                <p data-testid="damage-total" aria-hidden className="font-display text-3xl leading-none tabular-nums text-ember md:mb-2 md:text-6xl">
                  {billAmount(total)}
                </p>
              )}
              <p className="mt-1 font-display text-lg leading-tight text-cream md:text-4xl">{line.title}</p>
            </div>
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm leading-snug text-dust md:text-lg">
                {untouched && beat !== null ? `Your friend did ${billAmount(beat)} of damage. Beat it.` : line.how}
              </p>
              <div className="pointer-events-auto mt-1 flex shrink-0 justify-end gap-2">
                <button
                  type="button"
                  aria-pressed={loud}
                  onClick={() => {
                    if (loud) sound.stop()
                    else sound.start()
                    setLoud(!loud)
                  }}
                  className="tracked min-h-11 border border-cream/40 bg-ink/70 px-3 text-xs font-bold text-cream hover:border-cream"
                >
                  Sound {loud ? 'on' : 'off'}
                </button>
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => stage.current?.swingAtNext()}
                  className="tracked min-h-11 bg-circus px-4 text-xs font-bold text-cream hover:bg-flare"
                >
                  Swing
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <p role="status" className="sr-only">
        {state.damage.swings > 0 ? line.title : ''}
      </p>
      {billed && <Bill damage={state.damage} beat={beat} onAgain={onAgain} />}
    </section>
  )
}
