import Image from 'next/image'
import Link from 'next/link'

import type { Gallery } from '@/payload-types'
import { formatEventDateTime } from '@/lib/format'
import { galleryCover, galleryEvent, galleryPhotos } from '@/lib/galleries'
import { ArrowIcon } from './Icons'

/** A gallery on the Gallery page. Clicking it opens its event's page at the photos. */
export function GalleryCard({ gallery }: { gallery: Gallery }) {
  const event = galleryEvent(gallery)
  const cover = galleryCover(gallery)
  const count = galleryPhotos(gallery.photos).length
  const title = event?.title ?? gallery.title
  const body = (
    <>
      {cover?.url && (
        <Image
          src={cover.url}
          alt={cover.alt || title}
          fill
          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
      <div className="relative flex items-end justify-between gap-4 p-5">
        <div>
          <h2 className="font-display text-xl uppercase leading-tight md:text-2xl">{title}</h2>
          <p className="tracked mt-2 text-xs text-cream/80">
            {event && <>{formatEventDateTime(event.date)} · </>}
            {count} {count === 1 ? 'photo' : 'photos'}
          </p>
        </div>
        {event && <ArrowIcon className="h-6 w-6 shrink-0 transition-transform group-hover:translate-x-1" />}
      </div>
    </>
  )
  const className =
    'group relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-lg bg-night text-cream shadow-lg ring-1 ring-cream/10'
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
