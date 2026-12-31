import { ArrowIcon } from './Icons'
import { formatPrice } from '@/lib/format'

type Props = {
  /** What's on sale now (from currentTier), or that the night is sold out. */
  tier?: { name: string; price: number } | 'sold-out' | null
  /** External ticket link, used when the event doesn't sell through the site. */
  ticketUrl?: string | null
  /** The night is sold out and has a waitlist on this page. */
  waitlist?: boolean
}

/**
 * Phone-only bar pinned to the bottom of an event page so tickets are always one tap away.
 * Jumps to the ticket picker, or opens the external ticket link. Renders nothing when there's
 * nothing to buy.
 */
export function EventBuyBar({ tier, ticketUrl, waitlist = false }: Props) {
  const external = !tier && ticketUrl
  if (!tier && !external) return null
  const soldOut = tier === 'sold-out'
  const label = soldOut ? 'Sold out' : tier ? `${tier.name} · ${formatPrice(tier.price)}` : 'Tickets on sale'
  return (
    <div
      data-testid="buy-bar"
      data-buy-bar
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t-2 border-circus bg-ink/95 px-4 py-3 md:hidden"
    >
      <span className={`tracked truncate text-xs font-bold ${soldOut ? 'text-dust' : 'text-cream'}`}>{label}</span>
      {soldOut ? (
        waitlist && (
          <a href="#waitlist" className="tracked flex shrink-0 items-center gap-2 bg-circus px-4 py-2 text-xs font-bold text-cream">
            Join the waitlist <ArrowIcon className="h-4 w-4" />
          </a>
        )
      ) : external ? (
        <a
          href={ticketUrl!}
          target="_blank"
          rel="noopener noreferrer"
          className="tracked flex shrink-0 items-center gap-2 bg-circus px-4 py-2 text-xs font-bold text-cream"
        >
          Get tickets <ArrowIcon className="h-4 w-4" />
        </a>
      ) : (
        <a href="#tickets" className="tracked flex shrink-0 items-center gap-2 bg-circus px-4 py-2 text-xs font-bold text-cream">
          Buy tickets <ArrowIcon className="h-4 w-4" />
        </a>
      )}
    </div>
  )
}
