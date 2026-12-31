'use client'

import { useEffect, useState } from 'react'

import { endOf, timeLabel } from '@/lib/plan/runSheet'
import { guestNight, isShowing, telHref, type Tonight } from '@/lib/plan/tonight'
import { useMinutesSince } from './useMinutes'

const REFRESH_MS = 60_000

type Props = {
  tonight: Tonight
  /** Minutes since the start when the server made the page, shown until the browser's clock takes over. */
  at: number
}

/** On the night: who is on, who is next and how to get home. Keeps itself up to date. */
export function TonightPanel({ tonight: first, at: served }: Props) {
  const [tonight, setTonight] = useState<Tonight | null>(first)
  const at = useMinutesSince(first.date) ?? served
  const { eventId } = first

  useEffect(() => {
    const check = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const res = await fetch(`/api/tonight/${eventId}`)
        if (res.ok) setTonight(((await res.json()) as { tonight: Tonight | null }).tonight)
      } catch {
        // No signal in a basement: keep the times we have.
      }
    }
    const id = setInterval(check, REFRESH_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', check)
    }
  }, [eventId])

  if (!tonight || !isShowing(tonight, at)) return null
  const { sets, rides, clock } = tonight
  const { heading, now, next, percent, doors, finished, showTimes } = guestNight(tonight, at)
  const time = (offset: number) => timeLabel(offset, clock)

  return (
    <section aria-labelledby="tonight-heading" data-testid="tonight" className="mx-auto mb-10 max-w-5xl border-2 border-circus bg-night p-5 text-cream md:p-8">
      <h2 id="tonight-heading" className="tracked text-sm font-bold text-ember">
        {heading}
      </h2>
      <div className="mt-3 grid gap-8 md:grid-cols-2 md:gap-12">
        {/* With nothing to say about the music, the way home gets the whole panel. */}
        {(doors || showTimes || finished) && (
          <div>
            {doors && <p className="font-display text-3xl">Doors at {doors}</p>}
            {finished && <p className="font-display text-3xl">That’s a wrap. Thanks for coming.</p>}
            {now && (
              <div data-testid="on-now">
                <p className="text-lg text-dust">On now</p>
                <p aria-live="polite" className="font-display text-4xl leading-tight [overflow-wrap:anywhere] md:text-5xl">
                  {now.title}
                </p>
                <p className="mt-1 text-lg">Until {time(endOf(now))}</p>
                <div aria-hidden className="mt-3 h-2 bg-oxblood/50">
                  <span className="block h-full bg-bulb" style={{ width: `${percent}%` }} />
                </div>
              </div>
            )}
            {next && (
              <p data-testid="up-next" className="mt-4 text-xl [overflow-wrap:anywhere]">
                {now ? 'Next' : 'Up next'}: <strong>{next.title}</strong> at {time(next.start)}
              </p>
            )}
            {showTimes && (
              <>
                <h3 className="mt-6 text-lg font-bold">Set times</h3>
                <ol data-testid="set-times" className="mt-2 divide-y divide-cream/20">
                  {sets.map((s) => (
                    <li key={`${s.start} ${s.title}`} className={`grid grid-cols-[6rem_minmax(0,1fr)] gap-3 py-2 text-lg ${endOf(s) <= at ? 'text-dust line-through' : ''}`}>
                      <span className="tabular-nums">{time(s.start)}</span>
                      <span className="font-bold [overflow-wrap:anywhere]">{s.title}</span>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        )}
        {rides.length > 0 && (
          <div>
            <h3 className="font-display text-2xl">Getting home</h3>
            <ul data-testid="getting-home" className="mt-2 divide-y divide-cream/20">
              {rides.map((r) => (
                <li key={r.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                  <span className="min-w-0 flex-1 basis-32">
                    <span className="block text-lg font-bold">{r.name}</span>
                    {r.details && <span className="block text-base text-dust">{r.details}</span>}
                  </span>
                  {r.phone && (
                    <a href={telHref(r.phone)} aria-label={`Call ${r.name}, ${r.phone}`} className="flex min-h-11 items-center bg-circus px-4 text-lg font-bold text-cream hover:bg-flare">
                      {r.phone}
                    </a>
                  )}
                  {r.link && (
                    <a href={r.link} target="_blank" rel="noopener noreferrer" aria-label={`More info: ${r.name}`} className="flex min-h-11 items-center border-2 border-cream px-4 text-lg font-bold hover:bg-cream hover:text-ink">
                      More info
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  )
}
