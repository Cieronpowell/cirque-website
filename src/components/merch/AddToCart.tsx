'use client'

import { useState } from 'react'

import { addLine, MAX_PER_LINE, type ShopProduct } from '@/lib/merch/cart'
import type { MerchSize } from '@/lib/merch/sizes'
import { saveCart, useCart } from './useCart'

/** Size picker and Add button on a merch card. */
export function AddToCart({ product }: { product: ShopProduct }) {
  const cart = useCart()
  const only = product.sizes.length === 1 ? product.sizes[0].size : ''
  const [size, setSize] = useState<MerchSize | ''>(only)
  const [message, setMessage] = useState('')

  function add() {
    if (!size) return setMessage('Pick a size first.')
    const left = Math.min(product.sizes.find((s) => s.size === size)?.left ?? 0, MAX_PER_LINE)
    const have = cart?.find((l) => l.productId === product.id && l.size === size)?.quantity ?? 0
    if (have >= left) return setMessage(`That's all we can add: ${have} in your cart.`)
    const next = addLine(cart ?? [], { productId: product.id, size, quantity: 1 }, left)
    if (next === cart) return setMessage('Your cart is full.')
    saveCart(next)
    setMessage(`Added. ${have + 1} in your cart.`)
  }

  return (
    <div className="mt-auto space-y-2 pt-3">
      {only ? (
        only !== 'One size' && <p className="tracked text-xs text-sepia">{only}</p>
      ) : (
        <label className="block">
          <span className="sr-only">Size of {product.name}</span>
          <select
            value={size}
            onChange={(e) => {
              setSize(e.target.value as MerchSize)
              setMessage('')
            }}
            className="w-full rounded-sm border-2 border-circus bg-cream px-2 py-2 text-sm text-ink"
          >
            <option value="">Pick a size</option>
            {product.sizes.map((s) => (
              <option key={s.size} value={s.size} disabled={s.left === 0}>
                {s.size}
                {s.left === 0 ? ' (sold out)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        onClick={add}
        disabled={cart === null}
        className="tracked w-full rounded-sm bg-circus px-3 py-3 text-xs font-bold text-cream hover:bg-flare"
      >
        Add to cart<span className="sr-only">: {product.name}</span>
      </button>
      <p role="status" aria-live="polite" className="min-h-4 text-xs text-stub-ink">
        {message}
      </p>
    </div>
  )
}
