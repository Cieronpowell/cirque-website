import Image from 'next/image'
import Link from 'next/link'

import type { DJPhoto } from '@/lib/djs'

/** Photos a DJ is tagged in. Each opens full size; the caption links to the event it was taken at. */
export function DJPhotos({ name, photos }: { name: string; photos: DJPhoto[] }) {
  if (!photos.length) return null
  return (
    <ul aria-label={`Photos of ${name}`} className="columns-1 gap-4 sm:columns-2 lg:columns-3">
      {photos.map((p) => (
        <li key={p.id} data-testid="dj-photo" className="mb-4 break-inside-avoid">
          <figure className="overflow-hidden rounded-lg ring-1 ring-cream/10">
            <a href={p.url} target="_blank" rel="noopener noreferrer" aria-label={`Open photo: ${p.alt || name}`}>
              <Image
                src={p.url}
                alt={p.alt || `${name} at Cirque`}
                width={p.width ?? 1200}
                height={p.height ?? 800}
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                className="h-auto w-full transition-opacity hover:opacity-90"
              />
            </a>
            {(p.caption || p.event) && (
              <figcaption className="tracked bg-night p-3 text-xs text-cream/80">
                {p.caption}
                {p.caption && p.event && ' · '}
                {p.event && (
                  <Link href={`/events/${p.event.slug}`} className="text-cream underline hover:text-ember">
                    {p.event.title}
                  </Link>
                )}
              </figcaption>
            )}
          </figure>
        </li>
      ))}
    </ul>
  )
}
