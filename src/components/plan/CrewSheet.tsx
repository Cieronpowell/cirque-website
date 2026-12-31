'use client'

import { useEffect, useState } from 'react'

import { endOf, isFor, lengthLabel, nightState, peopleOn, timeLabel, type RunItem } from '@/lib/plan/runSheet'
import { useMinutesSince } from './useMinutes'

type Props = {
  date: string
  clock: number
  items: RunItem[]
  /** Loads the newest sheet. */
  refresh?: () => void
  /** Minutes since doors. Only for the demo and tests; the real page uses the clock. */
  at?: number
}

const REFRESH_MS = 30_000

/** What a DJ or crew member opens from the shared link: what's on, and when they are up. */
export function CrewSheet({ date, clock, items, refresh, at: pretend }: Props) {
  const real = useMinutesSince(date)
  const at = pretend ?? real
  const [me, setMe] = useState('')

  useEffect(() => {
    if (!refresh) return
    const check = () => document.visibilityState === 'visible' && refresh()
    const id = setInterval(check, REFRESH_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [refresh])

  const time = (offset: number) => timeLabel(offset, clock)
  const people = peopleOn(items)
  const state = at === null ? null : nightState(items, at)
  const mine = me ? items.filter((i) => isFor(i, me)) : []
  const myNext = at === null ? undefined : mine.find((i) => i.start > at)
  const onNow = Boolean(me && state?.now && isFor(state.now, me))

  return (
    <>
      {state?.now && (
        <section aria-label="Playing now" className="mb-6 rounded-2xl bg-white p-5 text-black" data-testid="crew-now">
          <p className="text-base font-semibold">Playing now</p>
          <p className="text-4xl font-bold">{state.now.title}</p>
          <p className="mt-1 text-lg">
            {lengthLabel(Math.ceil(state.left))} left, finishes {time(endOf(state.now))}
          </p>
          {state.next && (
            <p className="mt-2 text-lg">
              Next: <strong>{state.next.title}</strong> at {time(state.next.start)}
            </p>
          )}
        </section>
      )}

      {people.length > 0 && (
        <fieldset className="mb-6">
          <legend className="mb-2 text-lg font-semibold">Find yourself</legend>
          <div className="flex flex-wrap gap-2">
            {people.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={me === p}
                onClick={() => setMe(me === p ? '' : p)}
                className="min-h-11 rounded-full border-2 border-neutral-500 px-4 text-lg aria-pressed:border-white aria-pressed:bg-white aria-pressed:text-black"
              >
                {p}
              </button>
            ))}
          </div>
          <p role="status" className="mt-3 text-xl font-bold">
            {me && at !== null && (onNow ? `You’re on now, until ${time(endOf(state!.now!))}.` : myNext ? `${me}: ${myNext.kind === 'set' ? 'you’re on' : myNext.title} at ${time(myNext.start)}, in ${lengthLabel(Math.ceil(myNext.start - at))}.` : `Nothing left for ${me}.`)}
          </p>
        </fieldset>
      )}

      <ol className="divide-y divide-neutral-700" data-testid="crew-sheet">
        {items.map((i) => {
          const past = at !== null && (i.kind === 'set' ? endOf(i) : i.start) <= at
          const dim = me ? !isFor(i, me) : past
          return (
            <li key={i.id} className={`grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 py-3 ${dim ? 'text-neutral-400' : 'text-white'}`}>
              <span className="text-lg font-semibold tabular-nums">{time(i.start)}</span>
              <span>
                <span className={i.kind === 'set' ? 'block text-2xl font-bold' : 'block text-lg'}>{i.title}</span>
                <span className="block text-base">
                  {[i.kind === 'set' && `until ${time(endOf(i))}, ${lengthLabel(i.length)}`, i.who, i.note].filter(Boolean).join(' · ')}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
    </>
  )
}
