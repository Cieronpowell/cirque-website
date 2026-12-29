import Link from '@/components/SiteLink'

import { PageHero } from '@/components/PageHero'

export const metadata = { title: 'Page not found' }

export default function NotFound() {
  return (
    <>
      <PageHero title="Page not found" kicker="404" intro="That page doesn't exist, or the show has moved." />
      <section className="relative z-10 bg-ink px-4 pb-24 pt-10 md:px-6">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap gap-4">
          <Link href="/events" className="tracked bg-circus px-6 py-3 text-xs font-bold text-cream hover:bg-flare">
            See upcoming shows
          </Link>
          <Link href="/" className="tracked border-2 border-cream/30 px-6 py-3 text-xs font-bold text-cream hover:border-cream">
            Home
          </Link>
        </div>
      </section>
    </>
  )
}
