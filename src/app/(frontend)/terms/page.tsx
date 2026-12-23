import { notFound } from 'next/navigation'

import { LegalPage } from '@/components/LegalPage'
import { getClient, getLegalPages, legalPagesOn } from '@/lib/data'
import { isFeatureOn } from '@/lib/featureFlags'
import { getMerchSettings } from '@/lib/merch/service'
import { getTicketingSettings } from '@/lib/ticketing/settings'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Terms' }

export default async function TermsPage() {
  if (!(await legalPagesOn())) notFound()
  const payload = await getClient()
  const [legal, tickets, merch] = await Promise.all([
    getLegalPages(),
    getTicketingSettings(payload),
    isFeatureOn(payload, 'merchShop').then((on) => (on ? getMerchSettings(payload) : null)),
  ])
  // The same wording fans agree to at checkout, so the two can't disagree.
  const extra = [
    { heading: 'Ticket refunds', text: tickets.refundPolicy },
    ...(merch ? [{ heading: 'Merch returns', text: merch.policy }] : []),
  ]
  // The privacy officer only answers privacy questions, so they're left off this page.
  return <LegalPage title="Terms" details={{ ...legal, privacyOfficer: null }} content={legal.terms} extra={extra} />
}
