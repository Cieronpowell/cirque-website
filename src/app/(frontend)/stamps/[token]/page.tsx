import { notFound } from 'next/navigation'

import { PageHero } from '@/components/PageHero'
import Link from '@/components/SiteLink'
import { StampCard } from '@/components/stamps/StampCard'
import { getClient } from '@/lib/data'
import { cardsOf } from '@/lib/stamps/card'
import { rewardWords } from '@/lib/stamps/reward'
import { codeForCard, findStampCard } from '@/lib/stamps/service'
import { getTicketingSettings } from '@/lib/ticketing/service'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Your stamp card', robots: { index: false } }

type Props = { params: Promise<{ token: string }> }

export default async function StampsPage({ params }: Props) {
  const { token } = await params
  const payload = await getClient()
  const found = await findStampCard(payload, token)
  if (!found) notFound()
  const settings = (await getTicketingSettings(payload)).stamps
  const { size } = settings
  const gets = rewardWords(settings)
  const cards = cardsOf(found.stamps, size)
  // A code is normally made at the door. This also covers cards filled before there was a code to earn.
  const codes = await Promise.all(
    cards.map((card, i) => (card.length === size ? codeForCard(payload, found.email, i + 1, settings.promo) : null)),
  )
  const left = size - cards[cards.length - 1].length

  return (
    <>
      <PageHero title="Your stamps" intro="One for every night you've come to." />
      <section className="relative z-10 bg-ink px-4 pb-20 pt-10 text-cream/90 md:px-6">
        <div className="mx-auto max-w-xl space-y-8">
          <p className="text-lg" data-testid="stamp-status">
            {left === 0
              ? "That's a full card. Your next night starts a new one."
              : `${left} more ${left === 1 ? 'night' : 'nights'} to fill this card.${gets ? ` Fill it and you get ${gets}.` : ''}`}
          </p>
          {cards
            .map((card, i) => <StampCard key={i} number={i + 1} stamps={card} size={size} earned={codes[i]} />)
            .reverse()}
          <p className="text-sm text-dust">
            You get one stamp a night, when the first ticket you bought is scanned at the door. Buy with the same email each time
            so they all land here.
          </p>
          <Link href="/events" className="tracked inline-block bg-circus px-6 py-4 text-sm font-bold text-cream hover:bg-flare">
            See what&apos;s on
          </Link>
        </div>
      </section>
    </>
  )
}
