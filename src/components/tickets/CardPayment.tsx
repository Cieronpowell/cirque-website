'use client'

import { useEffect, useRef, useState } from 'react'

import { payTicketsAction, type PayState } from '@/lib/ticketing/actions'
import type { CardFormConfig } from '@/lib/ticketing/env'
import { formatCents } from '@/lib/ticketing/money'

/** The small part of Square's Web Payments SDK we use. https://developer.squareup.com/docs/web-payments/overview */
type SquareCard = {
  attach: (selector: string) => Promise<void>
  tokenize: (details: Record<string, unknown>) => Promise<{ status: string; token?: string; errors?: Array<{ message?: string }> }>
  destroy: () => Promise<boolean>
}
type SquareGlobal = { payments: (appId: string, locationId: string) => { card: () => Promise<SquareCard> } }

const SDK_URL = {
  sandbox: 'https://sandbox.web.squarecdn.com/v1/square.js',
  production: 'https://web.squarecdn.com/v1/square.js',
}

function loadSquare(environment: 'sandbox' | 'production'): Promise<SquareGlobal> {
  const w = window as unknown as { Square?: SquareGlobal }
  if (w.Square) return Promise.resolve(w.Square)
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SDK_URL[environment]}"]`)
    const script = existing ?? document.createElement('script')
    script.addEventListener('load', () => (w.Square ? resolve(w.Square) : reject(new Error('Square did not load'))))
    script.addEventListener('error', () => reject(new Error('Square did not load')))
    if (!existing) {
      script.src = SDK_URL[environment]
      script.async = true
      document.head.appendChild(script)
    }
  })
}

/** The connection dropped mid-payment, so we can't say whether the charge went through. */
const UNSURE = "We lost the connection and can't tell if the payment went through. Press Pay again: you won't be charged twice."

type Props = {
  config: Exclude<CardFormConfig, null>
  token: string
  orderNumber: string
  /** cents */
  total: number
  expiresAt: string
  buyer: { name: string; email: string }
  onStartAgain: (message?: string) => void
  onChangeTickets: () => void
  /** Charges the card token. Tickets unless the merch checkout passes its own. */
  pay?: (token: string, sourceId: string) => Promise<PayState>
  /** Called once it's paid, before moving to the order page. */
  onPaid?: () => void
  labels?: CardLabels
}

export type CardLabels = { region: string; held: string; again: string; change: string }
const TICKET_LABELS: CardLabels = { region: 'Pay for tickets', held: 'Tickets', again: 'Pick tickets again', change: 'Change tickets' }

function secondsLeft(expiresAt: string) {
  return Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000))
}

/**
 * Step two of buying tickets or merch: the card form. With real Square, Square's own fields
 * (an iframe) collect the card and give us a one-time token, so card numbers never touch our
 * server. In test mode a plain field stands in for it.
 */
export function CardPayment(props: Props) {
  const { config, pay: charge = payTicketsAction, labels = TICKET_LABELS } = props
  const [card, setCard] = useState<SquareCard | null>(null)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [fakeNumber, setFakeNumber] = useState('')
  const [left, setLeft] = useState<number | null>(null)
  const started = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)

  // The button that was pressed is gone, so move keyboard and screen reader users to this step.
  useEffect(() => heading.current?.focus(), [])

  useEffect(() => {
    const tick = () => setLeft(secondsLeft(props.expiresAt))
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, 1000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [props.expiresAt])

  useEffect(() => {
    if (config.kind !== 'square' || started.current) return
    started.current = true
    let made: SquareCard | null = null
    loadSquare(config.environment)
      .then((sq) => sq.payments(config.applicationId, config.locationId).card())
      .then(async (c) => {
        made = c
        await c.attach('#square-card')
        setCard(c)
      })
      .catch(() => setLoadError("The card form didn't load. Check your connection and refresh the page."))
    return () => {
      made?.destroy().catch(() => undefined)
    }
  }, [config])

  const timeUp = left === 0
  const ready = config.kind === 'fake' ? fakeNumber.trim().length > 0 : Boolean(card)

  async function pay() {
    if (busy || timeUp) return
    setBusy(true)
    setMessage('')
    try {
      let sourceId: string
      if (config.kind === 'fake') {
        sourceId = fakeNumber.replace(/\s/g, '') === '4111111111111111' ? 'fake-ok' : 'fake-decline'
      } else {
        const [givenName, ...rest] = props.buyer.name.trim().split(/\s+/)
        const result = await card!.tokenize({
          amount: (props.total / 100).toFixed(2),
          currencyCode: 'CAD',
          intent: 'CHARGE',
          customerInitiated: true,
          sellerKeyedIn: false,
          billingContact: { givenName, familyName: rest.join(' ') || undefined, email: props.buyer.email },
        })
        if (result.status !== 'OK' || !result.token) {
          setMessage(result.errors?.[0]?.message ?? 'Please check your card details.')
          return
        }
        sourceId = result.token
      }
      const res = await charge(props.token, sourceId)
      if (res.status === 'paid') {
        props.onPaid?.()
        window.location.assign(res.redirectUrl)
        return
      }
      if (res.status === 'error' && res.startAgain) props.onStartAgain(res.message)
      else if (res.status === 'error') setMessage(res.message)
    } catch {
      setMessage(UNSURE)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-4 px-7 py-5 md:px-8" aria-label={labels.region}>
      <h2 ref={heading} tabIndex={-1} className="rough font-display text-3xl text-circus">Payment</h2>
      <div className="flex justify-between text-sm">
        <span>Order {props.orderNumber}</span>
        <span className="font-bold" data-testid="pay-total">
          {formatCents(props.total)}
        </span>
      </div>
      <p className="text-xs text-sepia" data-testid="hold-timer">
        {left === null
          ? `${labels.held} held for a few minutes.`
          : timeUp
            ? 'Your hold has run out.'
            : `${labels.held} held for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
      </p>

      {config.kind === 'fake' ? (
        <label className="block text-sm">
          Card number (test mode: 4111 1111 1111 1111 pays, anything else is declined)
          <input
            value={fakeNumber}
            onChange={(e) => setFakeNumber(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            className="w-full rounded-sm border-2 border-circus bg-cream/60 px-3 py-2 text-ink"
          />
        </label>
      ) : (
        <div id="square-card" className="min-h-24" data-testid="square-card" />
      )}
      {config.kind === 'square' && config.environment === 'sandbox' && (
        <p className="text-xs text-sepia">Square test mode: use card 4111 1111 1111 1111, any future date, CVV 111.</p>
      )}

      <p role="status" aria-live="polite" className="min-h-5 text-sm text-circus">
        {loadError || message}
      </p>

      {timeUp ? (
        <button type="button" onClick={() => props.onStartAgain()} className="tracked w-full rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-flare">
          {labels.again}
        </button>
      ) : (
        <button
          type="button"
          onClick={pay}
          disabled={busy || !ready}
          className="tracked w-full rounded-sm bg-circus px-6 py-4 font-bold text-cream hover:bg-flare disabled:opacity-60"
        >
          {busy ? 'Paying…' : `Pay ${formatCents(props.total)}`}
        </button>
      )}
      <button type="button" onClick={props.onChangeTickets} disabled={busy} className="tracked block w-full text-center text-xs text-sepia underline">
        {labels.change}
      </button>
      <p className="text-center text-xs text-sepia">Secure payment by Square. Card details go straight to Square, never to the Cirque.</p>
    </section>
  )
}
