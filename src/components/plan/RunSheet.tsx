'use client'

import { useState } from 'react'

import type { RunSheetData } from '@/lib/plan/store'
import {
  catchUp,
  checkSheet,
  draftSheet,
  endOf,
  inOrder,
  jobsLeft,
  lengthLabel,
  minutesOver,
  moveSet,
  newId,
  nextSetStart,
  nightState,
  runLate,
  saveItem,
  setsOf,
  timeLabel,
  type RunItem,
} from '@/lib/plan/runSheet'
import { SHOWS_BEFORE } from '@/lib/plan/tonight'
import { CrewLink } from './CrewLink'
import { ItemEditor } from './ItemEditor'
import { useMinutesSince } from './useMinutes'
import { SAVE_TEXT, useSavedPlan } from './useSavedPlan'

type Props = {
  data: RunSheetData
  siteUrl: string
  /** Whether guests see the set times on the event page on the night. */
  guestsSee?: boolean
  /** Minutes since doors. Only for the demo and tests; the real page uses the clock. */
  at?: number
}

/** The page is "on the night" from the first job until a few hours after closing. */
const AFTERWARDS = 180

export function RunSheet({ data, siteUrl, guestsSee, at: pretend }: Props) {
  const { night, names, eventId } = data
  const { clock, end } = night
  const plan = useSavedPlan<RunItem[]>({ url: `/api/run-sheet/${eventId}`, initial: data.items, rev: data.rev, refreshMs: 15_000 })
  const real = useMinutesSince(night.date)
  const at = pretend ?? real
  const items = plan.value
  const [picked, setPicked] = useState<'plan' | 'live' | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [adding, setAdding] = useState<RunItem | null>(null)
  const [undo, setUndo] = useState<{ items: RunItem[]; after: RunItem[]; said: string } | null>(null)

  const first = items[0]?.start ?? 0
  const isTonight = at !== null && items.length > 0 && at >= Math.min(first, 0) && at <= (end ?? 300) + AFTERWARDS
  const view = picked ?? (isTonight ? 'live' : 'plan')
  const time = (offset: number) => timeLabel(offset, clock)

  /** Changes the sheet and remembers how it was, for Undo. */
  const change = (next: RunItem[], said: string) => {
    setUndo({ items, after: next, said })
    plan.change(next)
  }
  const close = () => {
    setEditing(null)
    setAdding(null)
  }

  if (!items.length && !adding) {
    return (
      <main className="plan">
        <div className="plan-start">
          <h2>Plan the night</h2>
          <p>
            {names.length
              ? `Start with ${names.join(', ')} splitting ${time(0)} to ${time(end ?? 240)}, plus the usual jobs from load in to lock up. Then change anything.`
              : 'Start with the usual jobs from load in to lock up. Add the lineup to the event first and it fills in set times too.'}
          </p>
          <button
            type="button"
            className="cirque-button"
            onClick={() => {
              // Stay on the plan to check it over, even if the night has already started.
              setPicked('plan')
              plan.change(draftSheet({ names, end }))
            }}
          >
            {names.length ? 'Fill it in from the lineup' : 'Start with the usual jobs'}
          </button>
        </div>
      </main>
    )
  }

  const problems = checkSheet(items, { names, end, clock })
  return (
    <main className="plan">
      <div className="plan-top">
        <div className="plan-tabs" role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'plan'} onClick={() => setPicked('plan')}>
            Plan
          </button>
          <button type="button" aria-pressed={view === 'live'} onClick={() => setPicked('live')}>
            On the night
          </button>
        </div>
        <p role="status" className={`plan-saved plan-saved--${plan.state}`}>
          {plan.state === 'refused' ? plan.error : SAVE_TEXT[plan.state]}
        </p>
      </div>

      {/* Gone once another phone's change arrives, or Undo would wipe that out too. */}
      {undo && undo.after === items && (
        <div className="plan-undo">
          <span>{undo.said}</span>
          <button
            type="button"
            onClick={() => {
              plan.change(undo.items)
              setUndo(null)
            }}
          >
            Undo
          </button>
        </div>
      )}

      {view === 'live' ? (
        <Live items={items} at={at} end={end} time={time} change={change} />
      ) : (
        <div className="plan-cols">
          <div>
            <ol className="plan-line" data-testid="run-sheet">
              {inOrder(items).map((i) =>
                editing === i.id ? (
                  <li key={i.id}>
                    <ItemEditor
                      item={i}
                      clock={clock}
                      onSave={(next, ripple) => {
                        change(saveItem(items, next, { ripple, end }), `${next.title} changed.`)
                        close()
                      }}
                      onRemove={() => {
                        change(items.filter((x) => x.id !== i.id), `${i.title} removed.`)
                        close()
                      }}
                      onCancel={close}
                      onMove={i.kind === 'set' && setsOf(items).length > 1 ? (by) => change(moveSet(items, i.id, by), `${i.title} moved.`) : undefined}
                    />
                  </li>
                ) : (
                  <li key={i.id}>
                    <button type="button" className={`plan-item plan-item--${i.kind}`} onClick={() => (setAdding(null), setEditing(i.id))}>
                      <span className="plan-time">{time(i.start)}</span>
                      <span className="plan-what">
                        <strong>{i.title}</strong>
                        <Details item={i} time={time} />
                      </span>
                      <span className="plan-edit">Edit</span>
                    </button>
                  </li>
                ),
              )}
            </ol>
            {adding ? (
              <ItemEditor
                item={adding}
                clock={clock}
                isNew
                onSave={(next) => {
                  change(saveItem(items, next, { ripple: false, end }), `${next.title} added.`)
                  close()
                }}
                onCancel={close}
              />
            ) : (
              <div className="plan-buttons">
                <button
                  type="button"
                  className="cirque-button cirque-button--ghost"
                  onClick={() => (setEditing(null), setAdding({ id: newId(), kind: 'set', title: '', start: nextSetStart(items), length: 60 }))}
                >
                  Add a set
                </button>
                <button
                  type="button"
                  className="cirque-button cirque-button--ghost"
                  onClick={() => (setEditing(null), setAdding({ id: newId(), kind: 'job', title: '', start: 0, length: 0 }))}
                >
                  Add a job
                </button>
              </div>
            )}
          </div>
          <div className="plan-side">
            <section className="cirque-card" aria-labelledby="plan-check">
              <h2 id="plan-check">{problems.length ? 'Worth a look' : 'Checked'}</h2>
              {problems.length ? (
                <ul className="plan-problems" data-testid="problems">
                  {problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              ) : (
                <p>Everyone on the lineup has a set, and there’s music from doors to close.</p>
              )}
              {data.venueNotes.loadIn && <p className="cirque-muted">Venue load-in: {data.venueNotes.loadIn}</p>}
              {data.venueNotes.curfew && <p className="cirque-muted">Venue curfew: {data.venueNotes.curfew}</p>}
            </section>
            {guestsSee && (
              <section className="cirque-card" aria-labelledby="plan-guests">
                <h2 id="plan-guests">What guests see</h2>
                <p>
                  From {time(-SHOWS_BEFORE)} on the night, the event page shows who is on now, who is next and the set times. Changes here show there within a minute.
                </p>
                <p>Jobs and notes are never shown. To keep a surprise guest off it, tick “Team only” on their set.</p>
              </section>
            )}
            <CrewLink eventId={eventId} title={night.title} siteUrl={siteUrl} firstKey={data.shareKey} ready={plan.rev > 0} />
          </div>
        </div>
      )}
    </main>
  )
}

function Details({ item, time }: { item: RunItem; time: (offset: number) => string }) {
  const parts = [
    item.kind === 'set' && `until ${time(endOf(item))}, ${lengthLabel(item.length)}`,
    item.who,
    item.note,
    item.teamOnly && 'Team only',
    item.done && 'Done',
  ].filter(Boolean)
  return parts.length ? <span className="plan-more">{parts.join(' · ')}</span> : null
}

type LiveProps = { items: RunItem[]; at: number | null; end: number | null; time: (offset: number) => string; change: (next: RunItem[], said: string) => void }

/** What's on, what's next, and one tap when it runs late. Big enough to read in a dark room. */
function Live({ items, at, end, time, change }: LiveProps) {
  if (at === null) return <p className="cirque-muted">Checking the time…</p>
  const s = nightState(items, at)
  const over = minutesOver(items, end)
  const caughtUp = over ? catchUp(items, at, end) : items
  const saves = over - minutesOver(caughtUp, end)
  const jobs = jobsLeft(items)
  const ticked = items.filter((i) => i.kind === 'job' && i.done)
  const tick = (id: string, done: boolean) => change(items.map((i) => (i.id === id ? { ...i, done } : i)), done ? 'Job ticked off.' : 'Job put back.')
  const late = (by: number) => change(runLate(items, at, by, end), `Everything still to come moved back ${by} minutes.`)

  return (
    <div className="plan-live">
      <section className="plan-now" aria-label="Playing now" data-testid="now">
        <p className="plan-clock">{time(Math.floor(at))}</p>
        {s.now ? (
          <>
            <h2>{s.now.title}</h2>
            <p>
              <strong>{lengthLabel(Math.ceil(s.left))} left</strong>, finishes {time(endOf(s.now))}
            </p>
            <div className="plan-progress" aria-hidden="true">
              <span style={{ width: `${s.percent}%` }} />
            </div>
          </>
        ) : (
          <h2>{s.stage === 'over' ? 'That’s the last set done' : s.stage === 'gap' ? 'No one is playing' : 'Not started yet'}</h2>
        )}
        {s.next && (
          <p className="plan-next">
            Next: <strong>{s.next.title}</strong> at {time(s.next.start)}, in {lengthLabel(Math.ceil(s.until))}
          </p>
        )}
      </section>

      {s.stage !== 'over' && (
        <section className="plan-late" aria-labelledby="plan-late">
          <h3 id="plan-late">Running late?</h3>
          <div className="plan-buttons">
            {[5, 10, 15].map((n) => (
              <button key={n} type="button" className="cirque-button cirque-button--ghost" onClick={() => late(n)}>
                +{n} min
              </button>
            ))}
          </div>
          {over > 0 && (
            <div className="plan-over" role="alert">
              <p>
                The music now finishes {lengthLabel(over)} after closing at {time(end!)}.
              </p>
              {saves > 0 ? (
                <button type="button" className="cirque-button" onClick={() => change(caughtUp, `Trimmed ${lengthLabel(saves)} off the sets still to come.`)}>
                  {saves < over ? `Trim ${lengthLabel(saves)} off the sets left` : 'Trim the sets left to finish on time'}
                </button>
              ) : (
                <p>The sets left are already as short as they can go.</p>
              )}
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="plan-jobs">
        <h3 id="plan-jobs">Jobs{jobs.length ? '' : ': all done'}</h3>
        <ul className="plan-jobs" data-testid="jobs">
          {[...jobs, ...ticked].map((j) => {
            const wait = j.start - at
            return (
              <li key={j.id}>
                <label data-late={!j.done && wait < 0}>
                  <input type="checkbox" checked={Boolean(j.done)} onChange={(e) => tick(j.id, e.target.checked)} />
                  <span>
                    <strong>{j.title}</strong>
                    <span className="plan-more">
                      {[time(j.start), !j.done && (wait < 0 ? `due ${lengthLabel(-wait)} ago` : `in ${lengthLabel(Math.ceil(wait))}`), j.who, j.note].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
