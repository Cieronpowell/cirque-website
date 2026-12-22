import type { Merch } from '@/payload-types'
import { formatPrice } from '@/lib/format'
import type { ShopProduct } from '@/lib/merch/cart'
import { mediaOf } from '@/lib/media'
import { ArrowIcon, TentIcon } from './Icons'
import { AddToCart } from './merch/AddToCart'
import { Photo } from './Photo'

/**
 * One piece of merch: photo, a swing tag with the price, and how to get it. Pass `shop` when it's
 * sold on the site (Add to cart); otherwise it shows its sizes and outside Buy link, if any.
 */
export function MerchItem({ item, shop }: { item: Merch; shop?: ShopProduct | null }) {
  const img = mediaOf(item.image)
  const price = formatPrice(item.price)
  const soldOut = !item.available || (shop ? shop.sizes.every((s) => s.left === 0) : false)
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
        {soldOut && <span className="stamp absolute bottom-3 right-2 -rotate-12 bg-cream/90 text-circus">Sold out</span>}
      </div>
      <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
        <h2 className="tracked text-sm font-bold md:text-base">{item.name}</h2>
        {item.description && <p className="mt-1 line-clamp-2 text-sm text-stub-ink/80 sm:line-clamp-none">{item.description}</p>}
        {shop && !soldOut && <AddToCart product={shop} />}
        {!shop && item.sizes && item.sizes.length > 0 && <p className="tracked mt-2 text-xs text-sepia">{item.sizes.join(' · ')}</p>}
        {!shop && item.buyUrl && item.available && (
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
