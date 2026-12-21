import { notFound } from 'next/navigation'

export const metadata = { title: 'Page not found' }

/** Sends unknown URLs to the themed not-found page instead of Next's default. */
export default function CatchAll() {
  notFound()
}
