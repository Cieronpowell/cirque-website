import Image from 'next/image'

import { PageHero } from '@/components/PageHero'
import { getGallery } from '@/lib/data'
import { mediaOf } from '@/lib/media'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Gallery' }

export default async function GalleryPage() {
  const photos = await getGallery()
  return (
    <>
      <PageHero title="Gallery" intro="Moments from under the big top." />
      <section className="bg-ink px-6 py-16">
        <div className="mx-auto max-w-6xl">
          {photos.length ? (
            <ul className="columns-1 gap-4 sm:columns-2 lg:columns-3">
              {photos.map((p) => {
                const img = mediaOf(p.image)
                if (!img) return null
                return (
                  <li key={p.id} className="mb-4 break-inside-avoid">
                    <figure className="overflow-hidden rounded-lg ring-1 ring-cream/10">
                      <Image
                        src={img.url}
                        alt={img.alt || p.caption || ''}
                        width={img.width ?? 1200}
                        height={img.height ?? 800}
                        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                        className="h-auto w-full"
                      />
                      {p.caption && <figcaption className="tracked bg-night p-3 text-xs text-cream/80">{p.caption}</figcaption>}
                    </figure>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-center text-cream/70">Photos are on their way.</p>
          )}
        </div>
      </section>
    </>
  )
}
