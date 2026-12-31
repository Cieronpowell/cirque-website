import { calendarLinks, type CalendarEvent } from '@/lib/calendar'
import { siteUrl } from '@/lib/ticketing/env'

/** Links that put an event in a fan's calendar. Not next/link, because the phone has to open the file itself. */
export function AddToCalendar({ event, className = '' }: { event: CalendarEvent; className?: string }) {
  const links = calendarLinks(siteUrl(), event)
  if (!links) return null
  const link = 'inline-flex min-h-11 items-center font-bold underline underline-offset-4 hover:no-underline'
  return (
    <div role="group" aria-label="Add to calendar" data-testid="add-to-calendar" className={`flex flex-wrap items-center gap-x-5 text-sm ${className}`}>
      <span>Add to calendar:</span>
      <a href={links.file} className={link}>
        Apple or Outlook
      </a>
      <a href={links.google} target="_blank" rel="noopener noreferrer" className={link}>
        Google
      </a>
    </div>
  )
}
