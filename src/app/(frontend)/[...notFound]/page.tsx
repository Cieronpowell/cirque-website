import { notFound } from 'next/navigation'

// The footer checks a feature switch, so this page can't be kept from an earlier visit.
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Page not found' }

/** Sends unknown URLs to the themed not-found page instead of Next's default. */
export default function CatchAll() {
  notFound()
}
