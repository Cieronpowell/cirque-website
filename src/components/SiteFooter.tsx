import Link from '@/components/SiteLink'

import { getSiteSettings, legalPagesOn } from '@/lib/data'
import { MotionToggle } from './MotionToggle'
import { Socials } from './Socials'

export async function SiteFooter() {
  const [settings, legal] = await Promise.all([getSiteSettings(), legalPagesOn()])
  return (
    <footer className="relative z-10 border-t-[3px] border-oxblood bg-[#0a0606] px-6 py-10 text-cream/80">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 md:flex-row">
        <div>
          <p className="font-display text-2xl text-cream">The Cirque</p>
          <p className="tracked text-xs">Whistler, BC</p>
        </div>
        <nav aria-label="Footer" className="tracked flex flex-wrap justify-center gap-6 text-xs">
          <Link href="/events">Events</Link>
          <Link href="/djs">DJs</Link>
          <Link href="/about">About</Link>
          <Link href="/gallery">Gallery</Link>
          <Link href="/merch">Merch</Link>
          <Link href="/signup">Sign up</Link>
        </nav>
        <Socials links={settings.socials} className="[&_a]:text-cream" />
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs text-dust/80">
        <p>© {new Date().getFullYear()} The Cirque Whistler</p>
        {legal && (
          <>
            <Link href="/privacy" className="py-1 underline">
              Privacy
            </Link>
            <Link href="/terms" className="py-1 underline">
              Terms
            </Link>
          </>
        )}
        <MotionToggle className="underline" />
      </div>
    </footer>
  )
}
