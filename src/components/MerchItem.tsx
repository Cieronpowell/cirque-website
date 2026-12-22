import type { Merch } from '@/payload-types'
import { formatPrice } from '@/lib/format'
import { mediaOf } from '@/lib/media'
import { ArrowIcon, TentIcon } from './Icons'
import { Photo } from './Photo'

/** One piece of merch: photo, a swing tag with the price, sizes, and a Buy link while it's available. */
export function MerchItem({ item }: { item: Merch }) {
  const img = mediaOf(item.image)
  const price = formatPrice(item.price)
  return (
    <article data-testid="merch-item" className="flex h-full flex-col bg-cream p-2 text-stub-ink shadow-xl">
      <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-night">
        {img ? (
          <Photo src={img.url} srcSet={img.srcSet} alt={img.alt} fill sizes="(min-width: 1024px) 33vw, 50vw" className="object-cover" />
        ) : (
          <TentIcon className="h-16 w-16 text-paper/60 md:h-24 md:w-24" />
        )}
        {price && (
          <span
            data-testid="price-tag"
            className="absolute left-2 top-2 -rotate-6 bg-bulb px-2 py-1 font-display text-lg leading-none text-stub-ink shadow md:text-xl"
          >
            {price}
          </span>
        )}
        {!item.available && <span className="stamp absolute bottom-3 right-2 -rotate-12 bg-cream/90 text-circus">Sold out</span>}
      </div>
      <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
        <h2 className="tracked text-sm font-bold md:text-base">{item.name}</h2>
        {item.description && <p className="mt-1 line-clamp-2 text-sm text-stub-ink/80 sm:line-clamp-none">{item.description}</p>}
        {item.sizes && item.sizes.length > 0 && <p className="tracked mt-2 text-xs text-sepia">{item.sizes.join(' · ')}</p>}
        {item.buyUrl && item.available && (
          <a
            href={item.buyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="tracked mt-auto inline-flex items-center gap-2 pt-3 text-xs font-bold text-circus"
          >
            Buy<span className="sr-only"> {item.name}</span> <ArrowIcon className="h-4 w-4" />
          </a>
        )}
      </div>
    </article>
  )
}
