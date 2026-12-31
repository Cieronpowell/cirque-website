import { placeOf, type VenueLike } from './venues'

/** Turns an event into something a phone's calendar understands. Pure, so it's unit tested. */

export type CalendarEvent = {
  id: number | string
  slug?: string | null
  title: string
  date: string
  endDate?: string | null
  summary?: string | null
  updatedAt?: string
  venue?: number | VenueLike | null
  city?: string | null
}

/** How long an event with no end time takes up in the calendar: a 10 PM start runs until 2 AM. */
const DEFAULT_HOURS = 4

export const calendarFilePath = (slug: string) => `/events/${slug}/calendar`

/** e.g. 20270119T060000Z. In UTC, so the phone shows it right in any time zone. */
const stamp = (at: Date) => at.toISOString().replace(/\.\d+/, '').replace(/[-:]/g, '')

function details(siteUrl: string, event: CalendarEvent) {
  const start = new Date(event.date)
  const { venue, name, city } = placeOf(event)
  return {
    start: stamp(start),
    end: stamp(event.endDate ? new Date(event.endDate) : new Date(start.getTime() + DEFAULT_HOURS * 3_600_000)),
    where: [name, venue?.address?.trim(), city].filter(Boolean).join(', '),
    url: `${siteUrl}/events/${event.slug}`,
  }
}

/** The two ways to add an event: a file for Apple and Outlook, and a link for Google. */
export function calendarLinks(siteUrl: string, event: CalendarEvent) {
  if (!event.slug) return null
  const { start, end, where, url } = details(siteUrl, event)
  const google = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates: `${start}/${end}`, details: url, location: where })
  return { file: `${siteUrl}${calendarFilePath(event.slug)}`, google: `https://calendar.google.com/calendar/render?${google}` }
}

const escapeText = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n')

/** Calendar files allow 75 bytes a line. Longer ones carry on after a space, never in the middle of a character. */
function fold(line: string) {
  const size = (s: string) => new TextEncoder().encode(s).length
  const lines = ['']
  for (const ch of line) {
    if (size(lines[lines.length - 1] + ch) > 75) lines.push(' ')
    lines[lines.length - 1] += ch
  }
  return lines.join('\r\n')
}

/** The .ics file for an event. Adding it again after a change updates the same entry, because the UID stays the same. */
export function calendarFile(siteUrl: string, event: CalendarEvent, now = new Date()) {
  const { start, end, where, url } = details(siteUrl, event)
  const changed = stamp(event.updatedAt ? new Date(event.updatedAt) : now)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//The Cirque Whistler//Events//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:event-${event.id}@${new URL(siteUrl).hostname}`,
    `DTSTAMP:${changed}`,
    `LAST-MODIFIED:${changed}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeText(event.title)}`,
    ...(where ? [`LOCATION:${escapeText(where)}`] : []),
    `DESCRIPTION:${escapeText([event.summary?.trim(), url].filter(Boolean).join('\n\n'))}`,
    `URL:${url}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}
