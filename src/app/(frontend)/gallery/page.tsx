import { GalleryCard } from '@/components/GalleryCard'
import { PageHero } from '@/components/PageHero'
import { getGalleries } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Gallery' }

export default async function GalleryPage() {
  const galleries = await getGalleries()
  return (
    <>
      <PageHero title="Gallery" intro="Moments from under the big top." />
      <section className="bg-ink px-6 py-16">
        <div className="mx-auto max-w-6xl">
          {galleries.length ? (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {galleries.map((g) => (
                <li key={g.id}>
                  <GalleryCard gallery={g} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-center text-cream/70">Photos are on their way.</p>
          )}
        </div>
      </section>
    </>
  )
}
