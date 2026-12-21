import { GalleryCard } from '@/components/GalleryCard'
import { PageHero } from '@/components/PageHero'
import { getGalleries } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Gallery' }

export default async function GalleryPage() {
  const galleries = await getGalleries()
  return (
    <>
      <PageHero title="Gallery" kicker="Photos from our shows" />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="mx-auto max-w-6xl">
          {galleries.length ? (
            <ul className="grid gap-6 sm:grid-cols-2 md:gap-8 lg:grid-cols-3">
              {galleries.map((g) => (
                <li key={g.id}>
                  <GalleryCard gallery={g} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dust">Photos are on their way.</p>
          )}
        </div>
      </section>
    </>
  )
}
