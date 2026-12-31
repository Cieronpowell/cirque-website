/**
 * What guests see on the event page on the night: who is on, who is next and how to get home. Pure
 * logic, no database. Set times come from the run sheet, cut down to what a guest may see.
 */
import { endOf, inOrder, nightState, timeLabel, USUAL_NIGHT, type RunItem } from './runSheet'

/** A set as guests see it: no notes, no names of who does what, nothing marked team only. */
export type GuestSet = Pick<RunItem, 'title' | 'start' | 'length'>
export type Ride = { name: string; details?: string | null; phone?: string | null; link?: string | null }

export type Tonight = {
  eventId: number
  /** ISO start. */
  date: string
  /** The start as minutes past midnight in Whistler. */
  clock: number
  /** Minutes from start to end, or null when the event has no end time. */
  end: number | null
  sets: GuestSet[]
  rides: Ride[]
}

/** Shown from three hours before doors, so set times never get out days ahead. */
export const SHOWS_BEFORE = 180
/** And for three hours after closing, for the way home. */
export const SHOWS_AFTER = 180

export const guestSets = (items: RunItem[]): GuestSet[] =>
  inOrder(items.filter((i) => i.kind === 'set' && !i.teamOnly)).map(({ title, start, length }) => ({ title, start, length }))

/** Whether the panel shows, `at` minutes from the event's start. */
export function isShowing({ end, sets }: Pick<Tonight, 'end' | 'sets'>, at: number) {
  const close = Math.max(end ?? USUAL_NIGHT, ...sets.map(endOf))
  return at >= -SHOWS_BEFORE && at <= close + SHOWS_AFTER
}

/** What the panel says at this minute. */
export function guestNight({ end, sets, clock }: Pick<Tonight, 'end' | 'sets' | 'clock'>, at: number) {
  const { now, next, percent } = nightState(sets.map((s, i) => ({ ...s, id: String(i), kind: 'set' as const })), at)
  return {
    /** An afternoon pop-up isn't "tonight". */
    heading: clock >= 5 * 60 && clock < 16 * 60 ? 'Today' : 'Tonight',
    now,
    next,
    percent,
    doors: at < 0 ? timeLabel(0, clock) : null,
    // Only the end time says the night is over. A set kept off this page may still be playing.
    finished: end !== null && at >= end && !now && !next,
    /** Once every set has been, the list is no use to anyone. */
    showTimes: Boolean(now || next),
  }
}

/** A number a phone can dial: "604-932-3333" becomes "tel:6049323333". */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`

type Dated = { date: string; endDate?: string | null }

/**
 * Which event /tonight opens: one that is on now (the latest to start), else the next to start, else
 * the last to finish. `events` are the ones close enough to count.
 */
export function pickTonight<T extends Dated>(events: T[], now: Date): T | null {
  const t = now.getTime()
  const start = (e: T) => Date.parse(e.date)
  const end = (e: T) => (e.endDate ? Date.parse(e.endDate) : start(e) + USUAL_NIGHT * 60_000)
  const latest = (list: T[], by: (e: T) => number) => list.reduce<T | null>((best, e) => (best && by(best) >= by(e) ? best : e), null)
  return (
    latest(events.filter((e) => start(e) <= t && end(e) > t), start) ??
    latest(events.filter((e) => start(e) > t), (e) => -start(e)) ??
    latest(events, end)
  )
}
