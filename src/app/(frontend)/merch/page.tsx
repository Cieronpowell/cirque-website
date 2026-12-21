import Image from 'next/image'

import { ArrowIcon, TentIcon } from '@/components/Icons'
import { PageHero } from '@/components/PageHero'
import { getMerch } from '@/lib/data'
import { formatPrice } from '@/lib/format'
import { mediaOf } from '@/lib/media'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Merch' }

export default async function MerchPage() {
  const items = await getMerch()
  return (
    <>
      <PageHero title="Merch" kicker="Official Cirque merch" />
      <section className="paper px-6 pb-20 pt-16">
        <div className="mx-auto max-w-6xl">
          {items.length ? (
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((m) => {
                const img = mediaOf(m.image)
                return (
                  <li key={m.id} data-testid="merch-item" className="overflow-hidden rounded-lg bg-cream shadow-md ring-1 ring-sepia/20">
                    <div className="relative flex aspect-square items-center justify-center bg-night">
                      {img ? (
                        <Image src={img.url} alt={img.alt} fill sizes="(min-width: 1024px) 33vw, 50vw" className="object-cover" />
                      ) : (
                        <TentIcon className="h-24 w-24 text-paper/60" />
                      )}
                      {!m.available && (
                        <span className="tracked absolute right-3 top-3 rounded-sm bg-circus px-2 py-1 text-xs text-cream">Sold out</span>
                      )}
                    </div>
                    <div className="p-5">
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="tracked text-lg font-bold">{m.name}</h2>
                        <span className="font-bold text-circus">{formatPrice(m.price)}</span>
                      </div>
                      {m.description && <p className="mt-2 text-sm text-ink/80">{m.description}</p>}
                      {m.sizes && m.sizes.length > 0 && <p className="tracked mt-3 text-xs text-sepia">{m.sizes.join(' · ')}</p>}
                      {m.buyUrl && m.available && (
                        <a
                          href={m.buyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tracked mt-4 inline-flex items-center gap-2 text-sm font-bold text-circus"
                        >
                          Buy <ArrowIcon className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-center text-sepia">Merch drops soon. Sign up to hear first.</p>
          )}
        </div>
      </section>
    </>
  )
}
