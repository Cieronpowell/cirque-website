import Link from '@/components/SiteLink'

import type { Event } from '@/payload-types'
import { populated } from '@/lib/djs'
import { mediaOf } from '@/lib/media'
import { DiscoIcon } from './Icons'
import { Photo } from './Photo'

/**
 * An event's lineup, set like a poster bill: DJs with profiles first (linked, with photo and
 * genres), then any other artists by name in smaller type.
 */
export function Lineup({ djs, others }: { djs: Event['djs']; others: Event['lineup'] }) {
  const profiles = populated(djs)
  const names = others ?? []
  if (!profiles.length && !names.length) return null
  return (
    <section aria-labelledby="lineup-heading" className="border-y-2 border-dashed border-cream/25 py-8">
      <h2 id="lineup-heading" className="tracked mb-6 text-xs font-bold text-ember">
        Lineup
      </h2>
      <ul className="space-y-5">
        {profiles.map((dj, i) => {
          const img = mediaOf(dj.photo)
          return (
            <li key={dj.id}>
              <Link href={`/djs/${dj.slug}`} className="group flex items-center gap-4">
                <span
                  className={`relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden border-4 border-cream bg-night shadow-lg ${
                    i % 2 ? 'rotate-3' : '-rotate-3'
                  }`}
                >
                  {img ? (
                    <Photo src={img.url} srcSet={img.srcSet} alt="" fill sizes="64px" className="object-cover grayscale-[40%]" />
                  ) : (
                    <DiscoIcon className="h-8 w-8 text-paper/60" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-3xl leading-none text-cream group-hover:text-ember md:text-4xl">
                    {dj.name}
                  </span>
                  {dj.genres && dj.genres.length > 0 && (
                    <span className="tracked mt-1 block text-xs text-dust">{dj.genres.join(' · ')}</span>
                  )}
                </span>
              </Link>
            </li>
          )
        })}
        {names.map((a) => (
          <li key={a.id ?? a.name} className="tracked text-lg font-bold text-dust">
            {a.name}
          </li>
        ))}
      </ul>
    </section>
  )
}
