import Link from '@/components/SiteLink'
import { notFound } from 'next/navigation'

import { DJLinks } from '@/components/DJLinks'
import { DJPhotos } from '@/components/DJPhotos'
import { EventStub } from '@/components/EventStub'
import { DiscoIcon } from '@/components/Icons'
import { PageHero } from '@/components/PageHero'
import { RichText } from '@/components/RichText'
import { getDJBySlug, getEventsForDJ, getPhotosOfDJ, linkPreviewsOn } from '@/lib/data'
import { parsePage } from '@/lib/djs'
import { pagePreview } from '@/lib/linkPreview'
import { mediaOf } from '@/lib/media'
import { Photo } from '@/components/Photo'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ photos?: string | string[] }>
}

export async function generateMetadata({ params }: Props) {
  const dj = await getDJBySlug((await params).slug)
  if (!dj) return { title: 'Page not found' }
  const page = { title: dj.name, description: dj.shortBio ?? undefined }
  return { ...page, ...((await linkPreviewsOn()) && pagePreview({ ...page, path: `/djs/${dj.slug}`, image: dj.photo })) }
}

export default async function DJPage({ params, searchParams }: Props) {
  const dj = await getDJBySlug((await params).slug)
  if (!dj) notFound()
  const img = mediaOf(dj.photo)
  const photoPage = parsePage((await searchParams).photos)
  const [{ upcoming, past }, photos] = await Promise.all([getEventsForDJ(dj.id), getPhotosOfDJ(dj.id, photoPage)])
  const intro = [dj.genres?.join(' ✶ '), dj.basedIn].filter(Boolean).join(' · ')

  return (
    <>
      <PageHero title={dj.name} kicker={dj.resident ? 'Resident DJ' : 'Guest DJ'} intro={intro || null} />
      <article className="relative z-10 bg-ink px-4 pb-20 pt-10 md:px-6 md:pt-16">
        <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_1.4fr] md:gap-14">
          <div className="space-y-8">
            <div className="mx-auto w-4/5 -rotate-2 bg-cream p-2 pb-8 shadow-2xl md:w-full md:p-3 md:pb-10">
              <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-night">
                {img ? (
                  <Photo
                    src={img.url}
                    srcSet={img.srcSet}
                    alt={img.alt || dj.name}
                    fill
                    sizes="(min-width: 768px) 40vw, 80vw"
                    className="object-cover grayscale-[30%] contrast-110"
                    priority
                  />
                ) : (
                  <DiscoIcon className="h-32 w-32 text-paper/60" />
                )}
                {dj.resident && <span className="stamp absolute right-3 top-3 -rotate-6 bg-cream/90 text-circus">Resident</span>}
              </div>
            </div>
            <div className="flex justify-center md:justify-start">
              <DJLinks name={dj.name} links={dj.links} />
            </div>
          </div>
          <div className="min-w-0">
            {dj.shortBio && <p className="mb-6 text-xl text-cream">{dj.shortBio}</p>}
            <div className="text-cream/85 [&_a]:text-ember [&_h2]:text-cream [&_h3]:text-cream">
              <RichText data={dj.bio} />
            </div>

            {upcoming.length > 0 && (
              <section aria-labelledby="upcoming-heading" className="mt-12">
                <h2 id="upcoming-heading" className="rough mb-5 font-display text-3xl text-cream md:text-4xl">
                  Catch {dj.name} at
                </h2>
                <div className="grid gap-3 md:gap-4">
                  {upcoming.map((e) => (
                    <EventStub key={e.id} event={e} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {past.length > 0 && (
          <section aria-labelledby="past-heading" className="mx-auto mt-16 max-w-5xl">
            <h2 id="past-heading" className="rough mb-5 font-display text-3xl text-dust md:text-4xl">
              Previous events
            </h2>
            <div className="grid gap-3 md:grid-cols-2 md:gap-4">
              {past.map((e) => (
                <EventStub key={e.id} event={e} past />
              ))}
            </div>
          </section>
        )}

        <div className="mx-auto mt-10 max-w-5xl">
          <Link href="/djs" className="tracked text-xs text-dust underline">
            All DJs
          </Link>
        </div>
      </article>

      {photos.photos.length > 0 && (
        <section id="photos" aria-labelledby="photos-heading" className="relative z-10 scroll-mt-8 border-t-2 border-oxblood bg-night px-4 py-16 md:px-6">
          <div className="mx-auto max-w-6xl">
            <h2 id="photos-heading" className="rough mb-2 font-display text-4xl text-cream md:text-5xl">
              Photos
            </h2>
            <p className="tracked mb-8 text-xs text-dust/70">
              {photos.total} {photos.total === 1 ? 'photo' : 'photos'}
            </p>
            <DJPhotos
              name={dj.name}
              photos={photos.photos}
              page={photos.page}
              totalPages={photos.totalPages}
              pageHref={(p) => `/djs/${dj.slug}?photos=${p}#photos`}
            />
          </div>
        </section>
      )}
    </>
  )
}
