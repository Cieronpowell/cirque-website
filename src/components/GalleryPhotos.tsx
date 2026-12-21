import Image from 'next/image'

import type { Gallery } from '@/payload-types'
import { galleryPhotos } from '@/lib/galleries'

/** A masonry grid of a gallery's photos, with captions. */
export function GalleryPhotos({ photos, title }: { photos: Gallery['photos']; title: string }) {
  const shown = galleryPhotos(photos)
  return (
    <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3" data-testid="gallery-photos">
      {shown.map((p, i) => (
        <li key={p.id ?? i} className="mb-4 break-inside-avoid">
          <figure className="bg-cream p-1.5 shadow-lg">
            <Image
              src={p.image.url!}
              alt={p.image.alt || p.caption || `${title} photo ${i + 1}`}
              width={p.image.width ?? 1200}
              height={p.image.height ?? 800}
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
              className="h-auto w-full"
            />
            {p.caption && <figcaption className="tracked px-1 pb-1 pt-2 text-xs text-[#1c0f0d]/80">{p.caption}</figcaption>}
          </figure>
        </li>
      ))}
    </ul>
  )
}
