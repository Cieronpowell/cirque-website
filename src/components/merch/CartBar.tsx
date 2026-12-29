'use client'

import Link from '@/components/SiteLink'

import { countItems, matchCart, merchTotals, type ShopProduct } from '@/lib/merch/cart'
import { formatCents } from '@/lib/ticketing/money'
import { ArrowIcon } from '../Icons'
import { useCart } from './useCart'

/** Pinned to the bottom of the Merch page once there's something in the cart. */
export function CartBar({ products }: { products: ShopProduct[] }) {
  const cart = useCart()
  const { lines } = matchCart(cart ?? [], products)
  if (!lines.length) return null
  const count = countItems(lines.map((l) => ({ productId: l.product.id, size: l.size, quantity: l.quantity })))
  const { subtotal } = merchTotals(lines.map((l) => ({ price: l.product.price, quantity: l.quantity })), { shipping: 0, gstEnabled: false, gstRate: 0 })
  return (
    <div data-testid="cart-bar" data-cart-bar className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-circus bg-ink/95 px-4 py-3">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <span className="tracked text-xs font-bold text-cream">
          {count} {count === 1 ? 'item' : 'items'} · {formatCents(subtotal)}
        </span>
        <Link href="/merch/cart" className="tracked flex shrink-0 items-center gap-2 bg-circus px-4 py-3 text-xs font-bold text-cream hover:bg-flare">
          View cart <ArrowIcon className="h-4 w-4" />
        </Link>
      </div>
    </div>
  )
}
