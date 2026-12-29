import Link from '@/components/SiteLink'

import type { Gallery } from '@/payload-types'
import { eventDateParts } from '@/lib/format'
import { galleryCover, galleryEvent, galleryPhotos } from '@/lib/galleries'
import { ArrowIcon } from './Icons'
import { srcSetOf } from '@/lib/images/sizes'
import { Photo } from './Photo'

/** A gallery on the Gallery page. Clicking it opens its event's page at the photos. */
export function GalleryCard({ gallery }: { gallery: Gallery }) {
  const event = galleryEvent(gallery)
  const cover = galleryCover(gallery)
  const count = galleryPhotos(gallery.photos).length
  const title = event?.title ?? gallery.title
  const date = event ? eventDateParts(event.date) : null
  const body = (
    <>
      <div className="relative aspect-[4/3] overflow-hidden bg-night">
        {cover?.url && (
          <Photo
            src={cover.url}
            srcSet={srcSetOf(cover)}
            alt={cover.alt || title}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover grayscale-[25%] contrast-110 transition duration-500 group-hover:scale-105 group-hover:grayscale-0"
          />
        )}
        <span className="stamp absolute right-2 top-2 rotate-6 bg-cream/90 text-circus">
          {count} {count === 1 ? 'photo' : 'photos'}
        </span>
      </div>
      <div className="flex items-end justify-between gap-4 px-2 pb-2 pt-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl leading-tight group-hover:text-circus md:text-2xl">{title}</h2>
          {date && (
            <p className="tracked mt-1 text-xs text-sepia">
              {date.weekday} {Number(date.day)} {date.month} {date.year}
            </p>
          )}
        </div>
        {event && <ArrowIcon className="h-5 w-5 shrink-0 text-circus transition-transform group-hover:translate-x-1" />}
      </div>
    </>
  )
  const className = 'group block bg-cream p-2 text-stub-ink shadow-xl transition motion-safe:hover:-rotate-1'
  return event?.slug ? (
    <Link href={`/events/${event.slug}#gallery`} data-testid="gallery-card" className={className}>
      {body}
    </Link>
  ) : (
    <div data-testid="gallery-card" className={className}>
      {body}
    </div>
  )
}
