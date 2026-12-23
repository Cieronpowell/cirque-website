import { notFound } from 'next/navigation'

import { LegalPage } from '@/components/LegalPage'
import { getLegalPages, legalPagesOn } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Privacy' }

export default async function PrivacyPage() {
  if (!(await legalPagesOn())) notFound()
  const legal = await getLegalPages()
  return <LegalPage title="Privacy" details={legal} content={legal.privacy} />
}
