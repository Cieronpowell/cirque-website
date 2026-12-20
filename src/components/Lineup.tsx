import Image from 'next/image'
import Link from 'next/link'

import type { Event } from '@/payload-types'
import { populated } from '@/lib/djs'
import { mediaOf } from '@/lib/media'
import { DiscoIcon } from './Icons'

/** An event's lineup: DJs with profiles (linked, with photo), then any other artists by name. */
export function Lineup({ djs, others }: { djs: Event['djs']; others: Event['lineup'] }) {
  const profiles = populated(djs)
  const names = others ?? []
  if (!profiles.length && !names.length) return null
  return (
    <section aria-labelledby="lineup-heading">
      <h2 id="lineup-heading" className="mb-4 mt-10 font-display text-3xl text-circus">Lineup</h2>
      <ul className="space-y-3">
        {profiles.map((dj) => {
          const img = mediaOf(dj.photo)
          return (
            <li key={dj.id}>
              <Link href={`/djs/${dj.slug}`} className="group flex items-center gap-4">
                <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-night ring-2 ring-circus">
                  {img ? (
                    <Image src={img.url} alt="" fill sizes="56px" className="object-cover" />
                  ) : (
                    <DiscoIcon className="h-8 w-8 text-paper/60" />
                  )}
                </span>
                <span>
                  <span className="tracked block text-lg font-bold group-hover:text-circus group-hover:underline">{dj.name}</span>
                  {dj.genres && dj.genres.length > 0 && (
                    <span className="tracked block text-xs text-sepia">{dj.genres.join(' · ')}</span>
                  )}
                </span>
              </Link>
            </li>
          )
        })}
        {names.map((a) => (
          <li key={a.id ?? a.name} className="tracked text-lg font-bold">
            {a.name}
          </li>
        ))}
      </ul>
    </section>
  )
}
