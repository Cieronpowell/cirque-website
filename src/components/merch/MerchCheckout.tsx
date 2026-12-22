'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useActionState, useState } from 'react'

import { submitKeepingFields } from '@/lib/keepForm'
import { buyMerchAction, cancelMerchCheckoutAction, payMerchAction, type BuyMerchState } from '@/lib/merch/actions'
import { PROVINCES } from '@/lib/merch/address'
import { matchCart, MAX_PER_LINE, merchTotals, setQuantity, type ShopProduct } from '@/lib/merch/cart'
import type { CardFormConfig } from '@/lib/ticketing/env'
import { formatCents } from '@/lib/ticketing/money'
import { ArrowIcon } from '../Icons'
import { CardPayment, type CardLabels } from '../tickets/CardPayment'
import { saveCart, useCart } from './useCart'

type Props = {
  products: ShopProduct[]
  /** Events someone can collect at, soonest first. */
  events: Array<{ id: string; label: string }>
  /** How cards are taken; null when online sales are off. */
  cardForm: CardFormConfig
  shipping: { enabled: boolean; price: number }
  gstEnabled: boolean
  gstRate: number
  policy: string
}

const LABELS: CardLabels = { region: 'Pay for merch', held: 'Items', again: 'Back to your cart', change: 'Change your order' }
const inputClass =
  'w-full rounded-sm border-2 border-circus bg-cream/60 px-3 py-2 text-ink placeholder:text-ink/50 aria-[invalid=true]:border-ember'

/**
 * The cart page: check the cart, say who and where, then pay by card right here. Going back from
 * the card step gives the held stock back and starts again with the details kept.
 */
export function MerchCheckout(props: Props) {
  const [round, setRound] = useState(0)
  const [notice, setNotice] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({ delivery: props.events.length || !props.shipping.enabled ? 'pickup' : 'ship' })
  return (
    <Steps
      key={round}
      {...props}
      notice={notice}
      details={details}
      setDetail={(name, value) => setDetails((d) => ({ ...d, [name]: value }))}
      restart={(message) => {
        setNotice(message ?? '')
        setRound((r) => r + 1)
      }}
    />
  )
}

type StepProps = Props & {
  notice: string
  details: Record<string, string>
  setDetail: (name: string, value: string) => void
  restart: (message?: string) => void
}

function Steps(props: StepProps) {
  const { details, setDetail } = props
  const [state, action, pending] = useActionState<BuyMerchState, FormData>(buyMerchAction, { status: 'idle' })
  const cart = useCart()

  if (state.status === 'pay' && props.cardForm) {
    return (
      <CardPayment
        config={props.cardForm}
        token={state.token}
        orderNumber={state.orderNumber}
        total={state.total}
        expiresAt={state.expiresAt}
        buyer={{ name: details.name ?? '', email: details.email ?? '' }}
        pay={payMerchAction}
        labels={LABELS}
        onPaid={() => saveCart([])}
        onStartAgain={(message) => props.restart(message)}
        onChangeTickets={() => {
          cancelMerchCheckoutAction(state.token)
            .catch(() => undefined)
            .finally(() => props.restart())
        }}
      />
    )
  }

  if (cart === null) return <p className="px-7 py-8 text-sepia md:px-8">Loading your cart…</p>
  const { lines, changed } = matchCart(cart, props.products)
  if (!lines.length) {
    return (
      <div className="space-y-4 px-7 py-8 md:px-8">
        <p>{cart.length ? 'What was in your cart has sold out.' : 'Your cart is empty.'}</p>
        <Link href="/merch" className="tracked inline-flex items-center gap-2 text-sm font-bold text-circus underline">
          See the merch <ArrowIcon className="h-4 w-4" />
        </Link>
      </div>
    )
  }

  const ship = props.shipping.enabled && details.delivery === 'ship'
  const canOrder = props.cardForm !== null && (props.events.length > 0 || props.shipping.enabled)
  const totals = merchTotals(
    lines.map((l) => ({ price: l.product.price, quantity: l.quantity })),
    { shipping: ship ? props.shipping.price : 0, gstEnabled: props.gstEnabled, gstRate: props.gstRate },
  )
  const err = (field: string) =>
    state.status === 'error' && state.field === field ? { 'aria-invalid': true, 'aria-describedby': 'merch-message' } : {}
  const field = (name: string) => ({
    name,
    value: details[name] ?? '',
    onChange: (e: { target: { value: string } }) => setDetail(name, e.target.value),
    className: inputClass,
    ...err(name),
  })

  return (
    <form action={action} onSubmit={submitKeepingFields(action)} className="space-y-5 px-7 py-5 md:px-8" aria-label="Your cart">
      <input
        type="hidden"
        name="cart"
        value={JSON.stringify(lines.map((l) => ({ productId: l.product.id, size: l.size, quantity: l.quantity })))}
      />
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {changed && <p className="border-l-4 border-circus pl-3 text-sm">Some of your cart sold out, so we&apos;ve updated it to what&apos;s left.</p>}

      <ul className="space-y-4">
        {lines.map(({ product, size, quantity, left }) => {
          const label = size === 'One size' ? product.name : `${product.name}, ${size}`
          return (
            <li key={`${product.id}-${size}`} data-testid="cart-line" className="flex gap-4 border-b border-sepia/30 pb-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden bg-night">
                {product.image && <Image src={product.image.url} alt="" fill sizes="80px" className="object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{product.name}</p>
                <p className="text-sm text-sepia">
                  {size === 'One size' ? '' : `${size} · `}
                  {formatCents(product.price)}
                </p>
                <div className="mt-2 flex items-center gap-4">
                  <label>
                    <span className="sr-only">How many: {label}</span>
                    <select
                      value={quantity}
                      onChange={(e) => saveCart(setQuantity(cart, product.id, size, Number(e.target.value)))}
                      className="rounded-sm border-2 border-circus bg-cream px-2 py-1"
                    >
                      {Array.from({ length: Math.min(left, MAX_PER_LINE) }, (_, i) => (
                        <option key={i + 1}>{i + 1}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => saveCart(setQuantity(cart, product.id, size, 0))}
                    className="py-1 text-sm text-sepia underline"
                  >
                    Remove <span className="sr-only">{label}</span>
                  </button>
                </div>
              </div>
              <p className="shrink-0 font-bold">{formatCents(product.price * quantity)}</p>
            </li>
          )
        })}
      </ul>

      {!canOrder ? (
        <p className="text-sm text-sepia">
          {props.cardForm ? 'Orders open again when our next event is announced, so you can pick yours up there.' : 'Online sales open soon.'}
        </p>
      ) : (
        <>
          {props.shipping.enabled ? (
            <fieldset className="space-y-2">
              <legend className="font-bold">How do you want it?</legend>
              {[
                ...(props.events.length ? [['pickup', 'Pick up at an event, free']] : []),
                ['ship', `Ship within Canada, ${props.shipping.price ? formatCents(props.shipping.price) : 'free'}`],
              ].map(([value, text]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="delivery"
                    value={value}
                    checked={details.delivery === value}
                    onChange={() => setDetail('delivery', value)}
                  />
                  {text}
                </label>
              ))}
            </fieldset>
          ) : (
            <input type="hidden" name="delivery" value="pickup" />
          )}

          <div className="grid gap-3">
            {!ship && (
              <label className="block text-sm">
                Pick up at
                <select required {...field('pickupEventId')}>
                  <option value="">Pick an event</option>
                  {props.events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block text-sm">
              Name
              <input required autoComplete="name" {...field('name')} />
            </label>
            <label className="block text-sm">
              Email (your order is sent here)
              <input type="email" required autoComplete="email" {...field('email')} />
            </label>
            {ship && (
              <>
                <label className="block text-sm">
                  Street address
                  <input required autoComplete="address-line1" {...field('line1')} />
                </label>
                <label className="block text-sm">
                  Unit (optional)
                  <input autoComplete="address-line2" {...field('line2')} />
                </label>
                <label className="block text-sm">
                  City or town
                  <input required autoComplete="address-level2" {...field('city')} />
                </label>
                <label className="block text-sm">
                  Province
                  <select required autoComplete="address-level1" {...field('province')}>
                    <option value="">Pick a province</option>
                    {Object.entries(PROVINCES).map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  Postal code
                  <input required autoComplete="postal-code" {...field('postalCode')} />
                </label>
              </>
            )}
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="acceptPolicy" required className="mt-1" {...err('acceptPolicy')} />
            <span>
              I agree: <em>{props.policy}</em>
            </span>
          </label>

          <dl className="space-y-1 text-sm" aria-label="Order summary">
            {[
              ['Items', totals.subtotal],
              ...(ship ? [['Shipping', totals.shipping]] : []),
              ...(totals.gst > 0 ? [['GST', totals.gst]] : []),
            ].map(([label, cents]) => (
              <div key={label} className="flex justify-between">
                <dt>{label}</dt>
                <dd>{formatCents(cents as number)}</dd>
              </div>
            ))}
            <div className="flex justify-between font-bold">
              <dt>Total</dt>
              <dd data-testid="total">{formatCents(totals.total)}</dd>
            </div>
          </dl>

          <p id="merch-message" role="status" aria-live="polite" className="min-h-5 text-sm text-circus">
            {state.status === 'error' ? state.message : props.notice}
          </p>
          <button
            type="submit"
            disabled={pending}
            className="tracked flex w-full items-center justify-center gap-2 rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-flare disabled:opacity-70"
          >
            {pending ? 'Holding your items…' : 'Continue to payment'} <ArrowIcon className="h-5 w-5" />
          </button>
        </>
      )}
      <Link href="/merch" className="tracked block text-center text-xs text-sepia underline">
        Keep shopping
      </Link>
    </form>
  )
}
