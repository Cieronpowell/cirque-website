import type { Event } from '@/payload-types'
import { categoryLabel, eventDateParts } from '@/lib/format'
import { lineupNames, sellsTickets } from '@/components/EventStub'
import { placeOf } from '@/lib/venues'

/** How a poster moves while you look at it. The numbers are what the shader switches on. */
export const ACTS = { curtain: 0, melt: 1, ball: 2, echo: 3, bulbs: 4 } as const
export type Act = keyof typeof ACTS

/** The acts events take turns at. The curtain opens the wall and the bulbs close it. */
const EVENT_ACTS: Act[] = ['ball', 'melt', 'echo']

export type Poster = {
  key: string
  act: Act
  /** Read out for the poster, and used on its link. */
  name: string
  /** The giant lines, each stretched to the full width of the sheet. */
  lines: string[]
  /** Small print along the top: left and right. */
  top: [string, string]
  /** Small print under the giant lines. */
  small: string[]
  href: string
  cta: string
}

const SMALL_WORDS = new Set(['at', 'the', 'and', 'of', 'in', 'x', 'vs', 'with', 'to', 'a', 'on', 'for', '&', 'b2b'])

/** The name of a night without the date some titles end in: the poster prints the date itself. */
export function posterTitle(title: string) {
  return title.split(' · ')[0].trim() || title.trim()
}

/**
 * Breaks a title into the lines of a poster. Small words ride with the word after them ("AT THE GLC")
 * and very short words pair up, so no line is a lone "AT" blown up to full width. At most `max` lines.
 */
export function posterLines(title: string, max = 4): string[] {
  const words = title.toUpperCase().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let carry: string[] = []
  for (const word of words) {
    carry.push(word)
    if (SMALL_WORDS.has(word.toLowerCase())) continue
    lines.push(carry.join(' '))
    carry = []
  }
  if (carry.length) lines.push([lines.pop(), ...carry].filter(Boolean).join(' '))
  // Too many lines: join the two neighbours that make the shortest pair, until it fits.
  while (lines.length > max) {
    let best = 0
    for (let i = 1; i < lines.length - 1; i++) {
      if ((lines[i] + lines[i + 1]).length < (lines[best] + lines[best + 1]).length) best = i
    }
    lines.splice(best, 2, `${lines[best]} ${lines[best + 1]}`)
  }
  return lines
}

export function eventPoster(event: Event, i: number): Poster {
  const d = eventDateParts(event.date)
  const { name: venue, city } = placeOf(event)
  const title = posterTitle(event.title)
  return {
    key: event.slug ?? String(event.id),
    act: EVENT_ACTS[i % EVENT_ACTS.length],
    name: event.title,
    lines: [...posterLines(title), `${d.weekday} ${d.day} ${d.month}`],
    top: [categoryLabel(event.category), venue || city || 'Whistler, BC'],
    small: lineupNames(event),
    href: `/events/${event.slug}`,
    cta: sellsTickets(event) ? 'Tickets' : 'Details',
  }
}

/** The whole wall, top sheet first: the name, each night, then the mailing list. */
export function buildPosters(events: Event[]): Poster[] {
  return [
    {
      key: 'the-cirque',
      act: 'curtain',
      name: 'The Cirque Whistler',
      lines: ['THE', 'CIRQUE'],
      top: ['Whistler, BC', 'Club nights'],
      small: [],
      href: '/events',
      cta: 'All events',
    },
    ...events.map(eventPoster),
    {
      key: 'never-miss-a-show',
      act: 'bulbs',
      name: 'Never miss a show',
      lines: ['NEVER', 'MISS', 'A SHOW'],
      top: ['Mailing list', 'Whistler, BC'],
      small: [],
      href: '#mailing-list',
      cta: 'Sign up',
    },
  ]
}
