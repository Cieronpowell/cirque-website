'use client'

import { useRouter } from 'next/navigation'

import type { RunItem } from '@/lib/plan/runSheet'
import { CrewSheet } from './CrewSheet'

/** The crew's sheet on the real site, where refreshing asks the server for the page again. */
export function CrewSheetPage(props: { date: string; clock: number; items: RunItem[] }) {
  const router = useRouter()
  return <CrewSheet {...props} refresh={router.refresh} />
}
