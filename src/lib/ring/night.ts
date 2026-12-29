import type { Event } from '@/payload-types'

import { populated } from '../djs'
import { eventDateParts } from '../format'
import { figureFor, type Figure } from './figure'
import { scoreFor, type Score } from './score'

/** Everything the stage and the speakers need for one night (or one DJ). */
export type Night = { id: string; title: string; figure: Figure; score: Score; href?: string }

/** A night's sound comes from the genres of the DJs on its bill, headliner first. */
export function nightOfEvent(event: Pick<Event, 'slug' | 'title' | 'djs'>): Night {
  const id = event.slug || event.title
  const genres = populated(event.djs).flatMap((d) => d.genres ?? [])
  return { id, title: event.title, figure: figureFor(id), score: scoreFor(id, genres), href: `/events/${event.slug}` }
}

export function nightOfDJ(dj: { slug?: string | null; name: string; genres?: string[] | null }): Night {
  const id = `dj:${dj.slug || dj.name}`
  // A DJ's first genre is what they're known for, so it decides, not the majority.
  return { id, title: dj.name, figure: figureFor(id), score: scoreFor(id, (dj.genres ?? []).slice(0, 1)) }
}

/** What the sand spells in the middle of a night's figure, e.g. "31" over "DEC". */
export function dateInSand(iso: string) {
  const { day, month } = eventDateParts(iso)
  return `${Number(day)}|${month}`
}
