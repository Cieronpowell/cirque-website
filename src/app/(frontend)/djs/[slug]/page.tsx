import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { DJLinks } from '@/components/DJLinks'
import { DJPhotos } from '@/components/DJPhotos'
import { EventCard } from '@/components/EventCard'
import { DiscoIcon } from '@/components/Icons'
import { PageHero } from '@/components/PageHero'
import { RichText } from '@/components/RichText'
import { getDJBySlug, getEventsForDJ, getPhotosOfDJ } from '@/lib/data'
import { parsePage } from '@/lib/djs'
import { mediaOf } from '@/lib/media'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ photos?: string | string[] }>
}

export async function generateMetadata({ params }: Props) {
  const dj = await getDJBySlug((await params).slug)
  return dj ? { title: dj.name, description: dj.shortBio ?? undefined } : {}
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
      <PageHero title={dj.name} intro={intro || null} />
      <article className="paper px-6 pb-20 pt-16">
        <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_1.3fr]">
          <div className="space-y-6">
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-night ring-4 ring-circus/80">
              {img ? (
                <Image src={img.url} alt={img.alt || dj.name} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" priority />
              ) : (
                <DiscoIcon className="h-32 w-32 text-paper/60" />
              )}
              {dj.resident && (
                <span className="tracked absolute left-3 top-3 rounded-sm bg-circus px-2 py-1 text-xs text-cream">Cirque resident</span>
              )}
            </div>
            <DJLinks name={dj.name} links={dj.links} />
          </div>
          <div>
            {dj.shortBio && <p className="mb-6 text-xl">{dj.shortBio}</p>}
            <RichText data={dj.bio} />

            {upcoming.length > 0 && (
              <section aria-labelledby="upcoming-heading">
                <h2 id="upcoming-heading" className="mb-5 mt-10 font-display text-3xl text-circus">
                  Catch {dj.name} at
                </h2>
                <div className="grid gap-5 sm:grid-cols-2">
                  {upcoming.map((e) => (
                    <EventCard key={e.id} event={e} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {past.length > 0 && (
          <section aria-labelledby="past-heading" className="mx-auto mt-16 max-w-5xl">
            <h2 id="past-heading" className="mb-5 font-display text-3xl text-sepia">Previous events</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((e) => (
                <EventCard key={e.id} event={e} />
              ))}
            </div>
          </section>
        )}

        <div className="mx-auto mt-10 max-w-5xl">
          <Link href="/djs" className="tracked text-xs text-sepia underline">
            All DJs
          </Link>
        </div>
      </article>

      {photos.photos.length > 0 && (
        <section id="photos" aria-labelledby="photos-heading" className="scroll-mt-8 bg-ink px-6 py-16">
          <div className="mx-auto max-w-6xl">
            <h2 id="photos-heading" className="mb-2 text-center font-display text-3xl text-cream">
              Photos
            </h2>
            <p className="tracked mb-8 text-center text-xs text-cream/60">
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
