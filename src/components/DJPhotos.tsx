import Link from '@/components/SiteLink'

import type { DJPhoto } from '@/lib/djs'
import { Photo } from './Photo'

type Props = {
  name: string
  photos: DJPhoto[]
  page?: number
  totalPages?: number
  /** Builds the link to another page of photos. */
  pageHref?: (page: number) => string
}

/**
 * Photos a DJ is tagged in, as a grid of small square thumbnails with page links underneath.
 * Each thumbnail opens the photo full size; its caption and a link to its event sit beneath it.
 */
export function DJPhotos({ name, photos, page = 1, totalPages = 1, pageHref = (p) => `?photos=${p}` }: Props) {
  if (!photos.length) return null
  return (
    <>
      <ul aria-label={`Photos of ${name}`} className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
        {photos.map((p) => (
          <li key={p.id} data-testid="dj-photo">
            <figure>
              <a
                href={p.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open photo: ${p.caption || p.alt || name}`}
                className="relative block aspect-square overflow-hidden rounded-md ring-1 ring-cream/10"
              >
                <Photo
                  src={p.url}
                  srcSet={p.srcSet}
                  alt={p.alt || `${name} at the Cirque`}
                  fill
                  sizes="(min-width: 768px) 16vw, (min-width: 640px) 25vw, 33vw"
                  className="object-cover transition-transform duration-300 hover:scale-105"
                />
              </a>
              {(p.caption || p.event) && (
                <figcaption className="text-xs text-cream/70">
                  {p.caption && <span className="block break-words pt-1.5 leading-4 text-cream/90">{p.caption}</span>}
                  {p.event && (
                    <Link
                      href={`/events/${p.event.slug}`}
                      title={p.event.title}
                      className="tracked block truncate py-1 leading-5 hover:text-cream hover:underline"
                    >
                      {p.event.title}
                    </Link>
                  )}
                </figcaption>
              )}
            </figure>
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <nav aria-label="Photo pages" className="tracked mt-8 flex items-center justify-center gap-6 text-xs text-cream/80">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} scroll={false} className="rounded-full border border-cream/40 px-4 py-1.5 hover:bg-cream/10">
              Newer
            </Link>
          ) : (
            <span aria-hidden className="invisible px-4 py-1.5">Newer</span>
          )}
          <span>
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} scroll={false} className="rounded-full border border-cream/40 px-4 py-1.5 hover:bg-cream/10">
              Older
            </Link>
          ) : (
            <span aria-hidden className="invisible px-4 py-1.5">Older</span>
          )}
        </nav>
      )}
    </>
  )
}
