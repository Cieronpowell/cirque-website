import Link from '@/components/SiteLink'

import type { Dj } from '@/payload-types'
import { mediaOf } from '@/lib/media'
import { DiscoIcon } from './Icons'
import { Photo } from './Photo'

/**
 * A DJ on the DJs page, as a pinned-up photo print: photo, name, genres and short bio, linking to
 * their profile. Residents get a stamp.
 */
export function DJCard({ dj, tilt = 0 }: { dj: Dj; tilt?: number }) {
  const img = mediaOf(dj.photo)
  const rotate = ['-rotate-1', 'rotate-1', 'rotate-0', '-rotate-2'][tilt % 4]
  return (
    <Link
      href={`/djs/${dj.slug}`}
      data-testid="dj-card"
      className={`group block bg-cream p-2 pb-4 text-stub-ink shadow-xl transition hover:rotate-0 hover:scale-[1.02] md:p-3 md:pb-5 ${rotate}`}
    >
      <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-night">
        {img ? (
          <Photo
            src={img.url}
            srcSet={img.srcSet}
            alt={img.alt || dj.name}
            fill
            sizes="(min-width: 1024px) 25vw, 50vw"
            className="object-cover grayscale-[40%] contrast-110 transition duration-500 group-hover:grayscale-0"
          />
        ) : (
          <DiscoIcon className="h-16 w-16 text-paper/60 md:h-24 md:w-24" />
        )}
        {dj.resident && (
          <span className="stamp absolute right-2 top-2 -rotate-6 bg-cream/90 text-circus">Resident</span>
        )}
      </div>
      <div className="px-1 pt-3">
        <h2 className="font-display text-xl leading-tight group-hover:text-circus md:text-2xl">{dj.name}</h2>
        {dj.genres && dj.genres.length > 0 && (
          <p className="tracked mt-1 text-xs text-sepia">{dj.genres.join(' · ')}</p>
        )}
        {dj.shortBio && <p className="mt-2 hidden text-sm text-stub-ink/80 sm:block">{dj.shortBio}</p>}
      </div>
    </Link>
  )
}
