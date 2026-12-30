import Link from '@/components/SiteLink'
import { formatDate } from '@/lib/format'
import type { Stamp } from '@/lib/stamps/card'
import { InkStamp } from './InkStamp'

/** One card: a stamp for each night, then the spots still to fill. */
export function StampCard({ number, stamps, size }: { number: number; stamps: Stamp[]; size: number }) {
  const heading = `stamp-card-${number}`
  return (
    <section aria-labelledby={heading} data-testid="stamp-card" className="stub paper px-6 py-6 shadow-2xl">
      <header className="flex items-baseline justify-between gap-4 border-b-2 border-dashed border-stub-ink/30 pb-3">
        <h2 id={heading} className="font-display text-2xl">
          Card {number}
        </h2>
        <p className="tracked text-xs font-bold">
          {stamps.length} of {size}
        </p>
      </header>
      <ol className="mt-5 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
        {stamps.map((s) => (
          <li key={s.eventId} data-testid="stamp" className="min-w-0 text-center">
            <div className="mx-auto aspect-square w-full max-w-32">
              <InkStamp eventId={s.eventId} date={s.date} />
            </div>
            <p className="mt-2 break-words text-sm font-bold leading-tight">
              {s.slug ? (
                <Link href={`/events/${s.slug}`} className="underline">
                  {s.title}
                </Link>
              ) : (
                s.title
              )}
            </p>
            <p className="sr-only">{formatDate(s.date)}</p>
          </li>
        ))}
        {Array.from({ length: size - stamps.length }, (_, i) => (
          <li key={`empty-${i}`} aria-hidden className="grid place-items-start justify-center">
            <div className="grid aspect-square w-32 max-w-full place-items-center rounded-full border-2 border-dashed border-stub-ink/35 font-display text-3xl text-stub-ink/40">
              {stamps.length + i + 1}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
