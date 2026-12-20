import Image from 'next/image'
import Link from 'next/link'

import type { Dj } from '@/payload-types'
import { mediaOf } from '@/lib/media'
import { DiscoIcon } from './Icons'

/** A DJ on the DJs page: photo, name, genres and short bio, linking to their profile. */
export function DJCard({ dj }: { dj: Dj }) {
  const img = mediaOf(dj.photo)
  return (
    <Link
      href={`/djs/${dj.slug}`}
      data-testid="dj-card"
      className="group block overflow-hidden rounded-lg bg-cream shadow-md ring-1 ring-sepia/20"
    >
      <div className="relative flex aspect-square items-center justify-center bg-night">
        {img ? (
          <Image
            src={img.url}
            alt={img.alt || dj.name}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover grayscale-[30%] transition duration-500 group-hover:scale-105 group-hover:grayscale-0"
          />
        ) : (
          <DiscoIcon className="h-24 w-24 text-paper/60" />
        )}
        {dj.resident && (
          <span className="tracked absolute left-3 top-3 rounded-sm bg-circus px-2 py-1 text-xs text-cream">Resident</span>
        )}
      </div>
      <div className="p-5">
        <h2 className="font-display text-2xl uppercase leading-tight text-ink group-hover:text-circus">{dj.name}</h2>
        {dj.genres && dj.genres.length > 0 && (
          <p className="tracked mt-2 text-xs text-sepia">{dj.genres.join(' · ')}</p>
        )}
        {dj.shortBio && <p className="mt-3 text-sm text-ink/80">{dj.shortBio}</p>}
      </div>
    </Link>
  )
}
